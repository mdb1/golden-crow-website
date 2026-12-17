// __tests__/health-readers.test.ts
//
// The pure half of the health dashboard readers (#566): turning recorded
// Google API responses into our rows. Fixtures are trimmed real responses from
// gcfitness-3476b (2026-12-07).

// The product-flow reader (flows.ts) talks to Firestore through the Admin SDK; it is
// mocked here with a hand-rolled db that records every query so the tests can assert
// the RANGES (previous window, 24 h shift) and the projections, not just the math.
const mockDb: { db: unknown } = { db: null };
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockDb.db,
}));

import {
  fetchClientEventCounts,
  formatTopCodes,
  formatWatchTopCodes,
  isInformationalClientEvent,
  millisOf,
  tallyClientEvents,
  tallyWatchEvents,
} from "@/lib/gc-fitness/health/client-events";
import { buildEndpointHealth } from "@/lib/gc-fitness/health/endpoints";
import { tallyFlowLogs } from "@/lib/gc-fitness/health/flow-logs";
import {
  ABANDON_GRACE_MS,
  abandonRange,
  buildProductFlows,
  fetchProductFlowCounts,
  previousRange,
  SCAN_CAP,
  tallyAbandon,
  tallyOverload,
  tallyQuickMode,
  type ProductFlowCounts,
} from "@/lib/gc-fitness/health/flows";
import { buildFirestoreCounts, buildIdentityCounts, platformOf } from "@/lib/gc-fitness/health/identity";
import { tallyInviteStatuses } from "@/lib/gc-fitness/health/invites";
import { buildFlows } from "@/lib/gc-fitness/health/load-health";
import { summarizeErrorEntries } from "@/lib/gc-fitness/health/logging";
import { addSeries, buildTimeSeriesUrl, fillBuckets, parseTimeSeries } from "@/lib/gc-fitness/health/monitoring";

const T0 = Date.parse("2026-12-07T12:00:00Z");
const HOUR = 3_600_000;

function series(labels: Record<string, string>, points: Array<[number, number]>) {
  return { labels, points: points.map(([t, v]) => ({ t, v })) };
}

describe("parseTimeSeries", () => {
  it("merges resource + metric labels, reads int64 and double values, sorts ascending", () => {
    const parsed = parseTimeSeries({
      timeSeries: [
        {
          metric: { labels: { response_code_class: "2xx" } },
          resource: { labels: { service_name: "coachaddclient" } },
          points: [
            { interval: { startTime: "2026-12-07T13:00:00Z", endTime: "2026-12-07T14:00:00Z" }, value: { int64Value: "3" } },
            { interval: { startTime: "2026-12-07T12:00:00Z", endTime: "2026-12-07T13:00:00Z" }, value: { int64Value: "1" } },
          ],
        },
        {
          resource: { labels: { service_name: "provisionguest" } },
          valueType: "DOUBLE",
          points: [{ interval: { startTime: "2026-12-07T12:00:00Z" }, value: { doubleValue: 115.9 } }],
        },
      ],
    });
    expect(parsed[0].labels).toEqual({ service_name: "coachaddclient", response_code_class: "2xx" });
    expect(parsed[0].points.map((p) => p.v)).toEqual([1, 3]);
    expect(parsed[1].points[0].v).toBeCloseTo(115.9);
  });

  it("builds the timeSeries.list URL with repeated groupBy fields", () => {
    const url = buildTimeSeriesUrl("gcfitness-3476b", {
      filter: 'metric.type="x"',
      startMs: T0,
      endMs: T0 + HOUR,
      alignmentSeconds: 300,
      aligner: "ALIGN_SUM",
      reducer: "REDUCE_SUM",
      groupBy: ["a", "b"],
    });
    const u = new URL(url);
    expect(u.pathname).toBe("/v3/projects/gcfitness-3476b/timeSeries");
    expect(u.searchParams.getAll("aggregation.groupByFields")).toEqual(["a", "b"]);
    expect(u.searchParams.get("aggregation.alignmentPeriod")).toBe("300s");
  });

  it("fillBuckets zero-fills gaps and addSeries sums point-wise", () => {
    const filled = fillBuckets([{ t: T0 + HOUR, v: 2 }], T0, T0 + 3 * HOUR, HOUR);
    expect(filled).toEqual([
      { t: T0, v: 0 },
      { t: T0 + HOUR, v: 2 },
      { t: T0 + 2 * HOUR, v: 0 },
    ]);
    expect(addSeries([{ t: T0, v: 1 }], [{ t: T0, v: 2 }, { t: T0 + HOUR, v: 5 }])).toEqual([
      { t: T0, v: 3 },
      { t: T0 + HOUR, v: 5 },
    ]);
  });
});

describe("buildEndpointHealth", () => {
  it("folds classes per service, computes rates, attaches p50/p95 and sorts worst first", () => {
    const rows = buildEndpointHealth({
      counts: [
        series({ service_name: "coachaddclient", response_code_class: "2xx" }, [[T0, 90], [T0 + HOUR, 8]]),
        series({ service_name: "coachaddclient", response_code_class: "5xx" }, [[T0 + HOUR, 2]]),
        series({ service_name: "auditusers", response_code_class: "2xx" }, [[T0, 500]]),
        series({ service_name: "provisionguest", response_code_class: "4xx" }, [[T0, 3]]),
      ],
      p50: [series({ service_name: "coachaddclient" }, [[T0, 120]])],
      p95: [series({ service_name: "coachaddclient" }, [[T0, 800]]), series({ service_name: "auditusers" }, [[T0, 20_000]])],
      startMs: T0,
      endMs: T0 + 2 * HOUR,
      bucketMs: HOUR,
    });
    expect(rows.map((r) => r.service)).toEqual(["coachaddclient", "auditusers", "provisionguest"]);
    const add = rows[0];
    expect(add).toMatchObject({ total: 100, ok2xx: 98, server5xx: 2, errorRate: 0.02, p50Ms: 120, p95Ms: 800, status: "warn", background: false });
    expect(add.requests).toEqual([{ t: T0, v: 90 }, { t: T0 + HOUR, v: 10 }]);
    expect(add.errors).toEqual([{ t: T0, v: 0 }, { t: T0 + HOUR, v: 2 }]);
    expect(rows[1]).toMatchObject({ service: "auditusers", background: true, status: "ok" });
    // 3 × 4xx and no 5xx: fine (4xx is the caller's problem, shown but not scored).
    expect(rows[2]).toMatchObject({ service: "provisionguest", total: 3, client4xx: 3, status: "ok", p95Ms: null });
  });
});

describe("identity + firestore readers", () => {
  it("maps API-key ids to platforms", () => {
    expect(platformOf("apikey:4c382f32-6f9e-49b3-adf2-c848fb8ba5e1")).toBe("android");
    expect(platformOf("apikey:9df311f7-761c-4988-8bbd-43e98eb727ca")).toBe("ios");
    expect(platformOf("serviceaccount:101156496707531756255")).toBe("other");
    expect(platformOf(undefined)).toBe("other");
  });

  it("counts SignInWithIdp / SignUp / CreateAuthUri per platform", () => {
    const method = (m: string) => `google.cloud.identitytoolkit.v1.AuthenticationService.${m}`;
    const android = "apikey:4c382f32-6f9e-49b3-adf2-c848fb8ba5e1";
    const ios = "apikey:9df311f7-761c-4988-8bbd-43e98eb727ca";
    const counts = buildIdentityCounts([
      series({ method: method("CreateAuthUri"), credential_id: android, response_code: "200" }, [[T0, 24]]),
      series({ method: method("SignInWithIdp"), credential_id: ios, response_code: "200" }, [[T0, 9]]),
      series({ method: method("SignInWithIdp"), credential_id: ios, response_code: "400" }, [[T0, 1]]),
      series({ method: method("SignUp"), credential_id: android, response_code: "200" }, [[T0, 4]]),
      series({ method: method("GetAccountInfo"), credential_id: android, response_code: "200" }, [[T0, 99]]),
    ]);
    expect(counts.webFlowStarts.android).toBe(24);
    expect(counts.signIn.android).toEqual({ ok: 0, failed: 0 });
    expect(counts.signIn.ios).toEqual({ ok: 9, failed: 1 });
    expect(counts.signUp.android).toEqual({ ok: 4, failed: 0 });
  });

  it("reads PERMISSION_DENIED as the 403 bucket", () => {
    const fs = buildFirestoreCounts([
      series({ response_code: "200" }, [[T0, 3483]]),
      series({ response_code: "403" }, [[T0, 2]]),
      series({ response_code: "429" }, [[T0, 2]]),
    ]);
    expect(fs).toEqual({ total: 3487, denied: 2, byCode: { "200": 3483, "403": 2, "429": 2 } });
  });
});

describe("invites + logs", () => {
  it("tallies the three marker statuses and ignores anything else", () => {
    expect(tallyInviteStatuses(["sent", "skipped", "skipped", "failed", undefined, "bogus"])).toEqual({ sent: 1, skipped: 2, failed: 1 });
  });

  it("summarizes ERROR entries per service with a text sample", () => {
    const s = summarizeErrorEntries([
      { severity: "ERROR", resource: { labels: { service_name: "coachaddclient" } }, textPayload: "SMTP not configured — invite NOT sent", timestamp: "t1" },
      { severity: "ERROR", resource: { labels: { service_name: "coachaddclient" } }, jsonPayload: { message: "boom" } },
      { severity: "CRITICAL", resource: { labels: { service_name: "drainpushqueue" } }, jsonPayload: { msg: "OOM" } },
    ]);
    expect(s.byService).toEqual({ coachaddclient: 2, drainpushqueue: 1 });
    expect(s.sample.map((x) => x.text)).toEqual(["SMTP not configured — invite NOT sent", "boom", "OOM"]);
  });
});

describe("buildFlows — the 2026-12-07 morning, as the dashboard would have shown it", () => {
  it("turns skipped invites and a dead Android web flow into red tiles", () => {
    const android = "apikey:4c382f32-6f9e-49b3-adf2-c848fb8ba5e1";
    const method = (m: string) => `google.cloud.identitytoolkit.v1.AuthenticationService.${m}`;
    const identity = buildIdentityCounts([
      series({ method: method("CreateAuthUri"), credential_id: android, response_code: "200" }, [[T0, 24]]),
      series({ method: method("SignUp"), credential_id: android, response_code: "200" }, [[T0, 10]]),
    ]);
    const endpoints = buildEndpointHealth({
      counts: [
        series({ service_name: "provisionguest", response_code_class: "2xx" }, [[T0, 10]]),
        series({ service_name: "coachresendinvite", response_code_class: "2xx" }, [[T0, 7]]),
      ],
      p50: [],
      p95: [],
      startMs: T0,
      endMs: T0 + HOUR,
      bucketMs: HOUR,
    });
    const flows = buildFlows({
      endpoints,
      previousEndpointTotals: new Map([["upgradeguestaccount", 6]]),
      identity,
      firestore: { total: 5000, denied: 0, byCode: { "200": 5000 } },
      invites: { sent: 0, skipped: 7, failed: 0 },
      errorLogs: { byService: {}, sample: [] },
      clientEvents: null,
      flowLogs: null,
    });
    const byKey = Object.fromEntries(flows.map((f) => [f.key, f]));
    // The two #1765 sources did not answer: no tile, no crash (load-health lists them as degraded).
    expect(flows.some((f) => f.key === "client-errors" || f.key === "fn-flow")).toBe(false);
    // coachResendInvite answered 200 seven times — the endpoint is green — and none went out.
    expect(byKey.invites.status).toBe("crit");
    // Seven attempts, zero sent: the headline is a real 0, not "no data".
    expect(byKey.invites.value).toEqual({ kind: "count", n: 0 });
    expect(byKey["web-flow-android"]).toMatchObject({ status: "crit", value: { kind: "ratio", a: 0, b: 24 } });
    expect(byKey["signin-android"]).toMatchObject({ status: "unknown", value: { kind: "none" } });
    expect(byKey["guest-conversion"]).toMatchObject({ status: "warn", value: { kind: "ratio", a: 0, b: 10 } });
    expect(byKey["firestore-denied"].status).toBe("ok");
    expect(byKey["error-logs"]).toMatchObject({ status: "ok", value: { kind: "count", n: 0 } });
    expect(endpoints.find((e) => e.service === "coachresendinvite")?.status).toBe("ok");
  });
});

// ── gc-fitness#1765: failures reported by the apps + the functions flow log ──

// Typed, not `as const`: a readonly `[]` is not an `EndpointHealth[]` and the
// tests-typecheck gate (`typecheck-tests.test.ts`) would reject every call below.
const NO_FLOWS: Omit<Parameters<typeof buildFlows>[0], "clientEvents" | "flowLogs"> = {
  endpoints: [],
  previousEndpointTotals: null,
  identity: null,
  firestore: null,
  invites: null,
  errorLogs: null,
};

describe("tallyClientEvents", () => {
  const row = (platform: unknown, flow: unknown, code: unknown) => ({ platform, flow, code });

  it("counts per platform and per flow, and names the three most frequent platform/flow/code triples", () => {
    const t = tallyClientEvents([
      ...Array.from({ length: 12 }, () => row("android", "signin.google", "no-credential")),
      ...Array.from({ length: 3 }, () => row("ios", "provisioning", "timeout")),
      row("ios", "workout.finalize", "permission-denied"),
      row("ios", "workout.finalize", "permission-denied"),
      row("android", "signin.apple", "cancelled"),
      // A malformed doc counts in the total only.
      row(undefined, 42, null),
    ]);
    expect(t.total).toBe(19);
    expect(t.byPlatform).toEqual({ ios: 5, android: 13 });
    expect(t.byFlow).toEqual({ "signin.google": 12, provisioning: 3, "workout.finalize": 2, "signin.apple": 1, "?": 1 });
    expect(t.topCodes).toEqual([
      { platform: "android", flow: "signin.google", code: "no-credential", n: 12 },
      { platform: "ios", flow: "provisioning", code: "timeout", n: 3 },
      { platform: "ios", flow: "workout.finalize", code: "permission-denied", n: 2 },
    ]);
    expect(t.capped).toBe(false);
    expect(formatTopCodes(t)).toBe("android signin.google/no-credential ×12 · ios provisioning/timeout ×3 · ios workout.finalize/permission-denied ×2");
  });

  it("watch.finish (gc-fitness#1875): committed / resolved / deferred are informational, every other code is a failure", () => {
    const t = tallyClientEvents([
      ...Array.from({ length: 5 }, () => row("ios", "watch.finish", "committed")),
      row("ios", "watch.finish", "self_assignment_resolved"),
      row("ios", "watch.finish", "deferred_to_live_vm"),
      row("ios", "watch.finish", "commit_failed:firestore.permission-denied"),
      row("ios", "watch.finish", "commit_failed:firestore.permission-denied"),
      row("ios", "watch.finish", "self_assignment_failed:firestore.unavailable"),
      row("ios", "watch.finish", "auth_missing"),
      row("ios", "watch.finish", "unparseable_log_id"),
      row("ios", "watch.finish", "assignment_not_found"),
      row("ios", "watch.finish", "client_mismatch"),
      // An unknown code of the flow must not hide.
      row("ios", "watch.finish", "something_new"),
      // `committed` means nothing outside watch.finish.
      row("android", "workout.finalize", "committed"),
    ]);
    expect(t.total).toBe(9);
    expect(t.byPlatform).toEqual({ ios: 8, android: 1 });
    expect(t.byFlow).toEqual({ "watch.finish": 8, "workout.finalize": 1 });
    expect(t.informational).toEqual({ "watch.finish": 7 });
    expect(t.topCodes[0]).toEqual({ platform: "ios", flow: "watch.finish", code: "commit_failed:firestore.permission-denied", n: 2 });
    expect(t.topCodes.some((c) => c.code === "committed" && c.flow === "watch.finish")).toBe(false);
    expect(isInformationalClientEvent("watch.finish", "committed")).toBe(true);
    expect(isInformationalClientEvent("watch.finish", "commit_failed:x")).toBe(false);
    expect(isInformationalClientEvent("signin.google", "committed")).toBe(false);
  });

  it("is empty and uncapped with no rows, capped at SCAN_CAP rows", () => {
    expect(tallyClientEvents([])).toEqual({
      total: 0,
      byPlatform: { ios: 0, android: 0 },
      byFlow: {},
      topCodes: [],
      informational: {},
      watch: { ios: { failures: 0, informational: 0, users: 0, topCodes: [], lastFailureAt: null }, android: { failures: 0, informational: 0, users: 0, topCodes: [], lastFailureAt: null } },
      capped: false,
    });
    expect(formatTopCodes(tallyClientEvents([]))).toBe("");
    expect(tallyClientEvents(Array.from({ length: SCAN_CAP }, () => row("ios", "provisioning", "x"))).capped).toBe(true);
  });
});

describe("fetchClientEventCounts", () => {
  it("reads `at` (server time) in the window and in the previous one with a capped projection", async () => {
    const seen: Seen = { counts: [], reads: [] };
    const range = { startMs: T0, endMs: T0 + HOUR };
    mockDb.db = makeDb(seen, {
      client_events: [
        { at: at(T0 + 1), platform: "ios", flow: "signin.apple", code: "no-identity-token" },
        { at: at(T0 + 2), platform: "android", flow: "signin.google", code: "no-credential" },
        { at: at(T0 + 3), platform: "android", flow: "signin.google", code: "no-credential" },
        // Previous window.
        { at: at(T0 - 10), platform: "android", flow: "signin.google", code: "no-credential" },
        // Outside both.
        { at: at(T0 - 2 * HOUR), platform: "ios", flow: "provisioning", code: "timeout" },
        // Device-clock field only: never matched (the reader ranges on `at`).
        { occurredAt: at(T0 + 4), platform: "ios", flow: "provisioning", code: "timeout" },
      ],
    });
    const c = await fetchClientEventCounts(range);
    expect(c.current).toMatchObject({ total: 3, byPlatform: { ios: 1, android: 2 } });
    expect(c.current.topCodes[0]).toEqual({ platform: "android", flow: "signin.google", code: "no-credential", n: 2 });
    expect(c.previous).toMatchObject({ total: 1, byPlatform: { ios: 0, android: 1 } });
    expect(seen.reads).toHaveLength(2);
    for (const r of seen.reads) {
      expect(r.collection).toBe("client_events");
      expect(r.fields).toEqual(["platform", "flow", "code", "uid", "at"]);
      expect(r.limit).toBe(SCAN_CAP);
      expect(r.filters.map((f) => f.field)).toEqual(["at", "at"]);
    }
    expect(seen.reads[1].filters.map((f) => f.value.getTime())).toEqual([T0 - HOUR, T0]);
  });

  it("the watch tile reads uid + at from the same projection (gc-fitness#1877)", async () => {
    const seen: Seen = { counts: [], reads: [] };
    mockDb.db = makeDb(seen, {
      client_events: [
        { at: at(T0 + 1), uid: "u1", platform: "ios", flow: "watch.session", code: "paired_not_installed" },
        { at: at(T0 + 9), uid: "u2", platform: "ios", flow: "watch.finish", code: "auth_missing" },
        { at: at(T0 + 5), uid: "u3", platform: "ios", flow: "watch.finish", code: "committed" },
      ],
    });
    const c = await fetchClientEventCounts({ startMs: T0, endMs: T0 + HOUR });
    expect(c.current.watch.ios).toMatchObject({ failures: 2, informational: 1, users: 2, lastFailureAt: T0 + 9 });
    expect(c.current.watch.android).toMatchObject({ failures: 0, informational: 0 });
  });
});

describe("tallyWatchEvents — «Relojes» per platform (gc-fitness#1877)", () => {
  const row = (platform: unknown, flow: unknown, code: unknown, uid: unknown, atMs: unknown) => ({ platform, flow, code, uid, at: atMs });

  it("splits Apple Watch / Wear OS, failures vs. informational, distinct users, top codes and the last failure", () => {
    const t = tallyWatchEvents([
      // Apple Watch: 37 finishes OK, 4 failures from 2 users.
      ...Array.from({ length: 30 }, (_, i) => row("ios", "watch.finish", "committed", `ok${i}`, at(T0 + i))),
      ...Array.from({ length: 5 }, () => row("ios", "watch.finish", "self_assignment_resolved", "ok", at(T0))),
      ...Array.from({ length: 2 }, () => row("ios", "watch.finish", "deferred_to_live_vm", "ok", at(T0))),
      row("ios", "watch.session", "paired_not_installed", "u1", at(T0 + 100)),
      row("ios", "watch.session", "paired_not_installed", "u1", at(T0 + 300)),
      row("ios", "watch.session", "activation_failed:7", "u2", at(T0 + 200)),
      row("ios", "watch.finish", "commit_failed:firestore.unavailable", "u2", { toMillis: () => T0 + 250 }),
      // Wear OS: three users, one without a uid (its own "?" bucket), one with no readable `at`.
      row("android", "watch.finish", "auth_missing", undefined, at(T0 + 50)),
      row("android", "watch.finish", "client_mismatch", "a1", T0 + 70),
      row("android", "watch.session", "paired_not_installed", "a2", "not-a-time"),
      row("android", "watch.finish", "committed", "a3", at(T0)),
      // Not watch flows, or not a known platform: ignored here.
      row("ios", "workout.finalize", "permission-denied", "u9", at(T0 + 999)),
      row("ios", "signin.google", "no-credential", "u9", at(T0 + 999)),
      row("web", "watch.finish", "auth_missing", "w1", at(T0 + 999)),
      row(undefined, "watch.session", "paired_not_installed", "w2", at(T0 + 999)),
    ]);
    expect(t.ios).toEqual({
      failures: 4,
      informational: 37,
      users: 2,
      topCodes: [
        { flow: "watch.session", code: "paired_not_installed", n: 2 },
        { flow: "watch.finish", code: "commit_failed:firestore.unavailable", n: 1 },
        { flow: "watch.session", code: "activation_failed:7", n: 1 },
      ],
      lastFailureAt: T0 + 300,
    });
    expect(formatWatchTopCodes(t.ios)).toBe(
      "watch.session/paired_not_installed ×2 · watch.finish/commit_failed:firestore.unavailable ×1 · watch.session/activation_failed:7 ×1",
    );
    expect(t.android).toEqual({
      failures: 3,
      informational: 1,
      users: 3,
      topCodes: [
        { flow: "watch.finish", code: "auth_missing", n: 1 },
        { flow: "watch.finish", code: "client_mismatch", n: 1 },
        { flow: "watch.session", code: "paired_not_installed", n: 1 },
      ],
      lastFailureAt: T0 + 70,
    });
  });

  it("only successes: zero failures, no last failure; nothing: all zeros", () => {
    const t = tallyWatchEvents([row("ios", "watch.finish", "committed", "u1", at(T0))]);
    expect(t.ios).toEqual({ failures: 0, informational: 1, users: 0, topCodes: [], lastFailureAt: null });
    expect(tallyWatchEvents([])).toEqual({ ios: { failures: 0, informational: 0, users: 0, topCodes: [], lastFailureAt: null }, android: { failures: 0, informational: 0, users: 0, topCodes: [], lastFailureAt: null } });
    expect(formatWatchTopCodes(tallyWatchEvents([]).ios)).toBe("");
  });

  it("millisOf reads Timestamps, Dates and numbers", () => {
    expect(millisOf({ toMillis: () => 42 })).toBe(42);
    expect(millisOf(new Date(7))).toBe(7);
    expect(millisOf(9)).toBe(9);
    expect(millisOf("x")).toBeNull();
    expect(millisOf(new Date(Number.NaN))).toBeNull();
    expect(millisOf(null)).toBeNull();
  });
});

describe("tallyFlowLogs", () => {
  const line = (flow: unknown, step: unknown, outcome: unknown) => ({
    severity: outcome === "failed" ? "ERROR" : "INFO",
    resource: { labels: { service_name: "coachaddclient" } },
    jsonPayload: { flow, step, outcome, message: `[flow] ${flow}.${step} ${outcome}` },
  });

  it("folds the lines per flow × outcome and counts the failing steps", () => {
    const t = tallyFlowLogs([
      line("invite", "send", "ok"),
      line("invite", "send", "ok"),
      line("invite", "send", "skipped"),
      line("invite", "lookup", "failed"),
      line("invite", "send", "failed"),
      line("invite", "send", "failed"),
      line("provisioning", "claims", "ok"),
      line("provisioning", "gate", "rejected"),
      // Not flow lines: no flow / unknown outcome / numeric flow.
      { jsonPayload: { message: "hello" } },
      line("invite", "send", "maybe"),
      line(7, "send", "ok"),
    ]);
    expect(t).toEqual({
      invite: { ok: 2, skipped: 1, failed: 3, rejected: 0, failedSteps: { lookup: 1, send: 2 } },
      provisioning: { ok: 1, skipped: 0, failed: 0, rejected: 1, failedSteps: {} },
    });
    expect(tallyFlowLogs([])).toEqual({});
  });
});

describe("buildFlows — the #1765 tiles", () => {
  it("client-errors: amber on a handful, red from ten, with the top triples and the delta", () => {
    const tally = (n: number) => tallyClientEvents(Array.from({ length: n }, () => ({ platform: "android", flow: "signin.google", code: "no-credential" })));
    const [amber] = buildFlows({ ...NO_FLOWS, clientEvents: { current: tally(3), previous: tally(0) }, flowLogs: null });
    expect(amber).toMatchObject({
      key: "client-errors",
      status: "warn",
      value: { kind: "count", n: 3 },
      values: { total: 3, ios: 0, android: 3, previous: 0, top: "android signin.google/no-credential ×3" },
      source: "firestore",
      delta: null,
    });
    expect(amber.reasons).toEqual([
      { key: "clientErrors", values: { count: 3 } },
      { key: "logSample", values: undefined, text: "android signin.google/no-credential ×3" },
    ]);

    const [red] = buildFlows({ ...NO_FLOWS, clientEvents: { current: tally(12), previous: tally(4) }, flowLogs: null });
    expect(red).toMatchObject({ status: "crit", value: { kind: "count", n: 12 }, delta: 2 });
    expect(red.reasons[0]).toEqual({ key: "clientErrorsCrit", values: { count: 12, limit: 10 } });

    const [green] = buildFlows({ ...NO_FLOWS, clientEvents: { current: tally(0), previous: tally(0) }, flowLogs: null });
    expect(green).toMatchObject({ status: "ok", value: { kind: "count", n: 0 }, values: { top: "—" }, reasons: [] });
  });

  it("client-errors: watch.finish successes stay out of the count and are named apart (gc-fitness#1875)", () => {
    const current = tallyClientEvents([
      ...Array.from({ length: 20 }, () => ({ platform: "ios", flow: "watch.finish", code: "committed" })),
      { platform: "ios", flow: "watch.finish", code: "deferred_to_live_vm" },
    ]);
    const [green] = buildFlows({ ...NO_FLOWS, clientEvents: { current, previous: tallyClientEvents([]) }, flowLogs: null });
    expect(green).toMatchObject({ key: "client-errors", status: "ok", value: { kind: "count", n: 0 }, values: { total: 0, ios: 0, top: "—" } });
    expect(green.reasons).toEqual([{ key: "clientWatchFinishInfo", values: { count: 21 } }]);

    const withFailure = tallyClientEvents([
      { platform: "ios", flow: "watch.finish", code: "committed" },
      { platform: "ios", flow: "watch.finish", code: "client_mismatch" },
    ]);
    const [amber] = buildFlows({ ...NO_FLOWS, clientEvents: { current: withFailure, previous: tallyClientEvents([]) }, flowLogs: null });
    expect(amber).toMatchObject({ status: "warn", value: { kind: "count", n: 1 } });
    expect(amber.reasons).toEqual([
      { key: "clientErrors", values: { count: 1 } },
      { key: "logSample", values: undefined, text: "ios watch.finish/client_mismatch ×1" },
      { key: "clientWatchFinishInfo", values: { count: 1 } },
    ]);
  });

  it("watch-ios / watch-android (gc-fitness#1877): per platform, healthy when only successes, amber/red by users, last failure in ms", () => {
    const NOW = T0 + 2 * HOUR;
    const rows = [
      ...Array.from({ length: 37 }, () => ({ platform: "ios", flow: "watch.finish", code: "committed", uid: "ok", at: at(T0) })),
      { platform: "android", flow: "watch.session", code: "paired_not_installed", uid: "a1", at: at(T0) },
      { platform: "android", flow: "watch.session", code: "paired_not_installed", uid: "a1", at: at(T0 + HOUR) },
    ];
    const previous = tallyClientEvents([{ platform: "android", flow: "watch.finish", code: "auth_missing", uid: "x", at: at(T0 - 1) }]);
    const flows = buildFlows({ ...NO_FLOWS, clientEvents: { current: tallyClientEvents(rows), previous }, flowLogs: null, now: NOW });
    expect(flows.map((f) => f.key)).toEqual(["client-errors", "watch-ios", "watch-android"]);
    const [, ios, android] = flows;
    // "0 failures, 37 finishes OK" reads as healthy, not as "no data".
    expect(ios).toMatchObject({
      status: "ok",
      value: { kind: "count", n: 0 },
      values: { failures: 0, users: 0, ok: 37, previous: 0, top: "—" },
      source: "firestore",
    });
    expect(ios.reasons).toEqual([{ key: "watchInformational", values: { count: 37 } }]);
    expect(android).toMatchObject({
      status: "warn",
      value: { kind: "count", n: 2 },
      values: { failures: 2, users: 1, ok: 0, previous: 1, top: "watch.session/paired_not_installed ×2" },
    });
    expect(android.reasons).toEqual([
      { key: "watchFailures", values: { count: 2, users: 1 } },
      { key: "logSample", values: undefined, text: "watch.session/paired_not_installed ×2" },
      { key: "watchLastFailure", values: { agoMs: HOUR } },
    ]);

    // Three distinct users on Wear OS: red. No watch doc at all on iOS: grey, "—".
    const red = buildFlows({
      ...NO_FLOWS,
      clientEvents: {
        current: tallyClientEvents(["a", "b", "c"].map((uid) => ({ platform: "android", flow: "watch.finish", code: "client_mismatch", uid, at: at(T0) }))),
        previous: tallyClientEvents([]),
      },
      flowLogs: null,
      now: T0,
    });
    const byKey = Object.fromEntries(red.map((f) => [f.key, f]));
    expect(byKey["watch-android"]).toMatchObject({ status: "crit", value: { kind: "count", n: 3 } });
    expect(byKey["watch-android"].reasons[0]).toEqual({ key: "watchFailuresCrit", values: { count: 3, users: 3, limit: 3 } });
    expect(byKey["watch-ios"]).toMatchObject({ status: "unknown", value: { kind: "none" }, reasons: [{ key: "noWatchEvents" }] });
  });

  it("client-errors: a capped projection says so", () => {
    const capped = { ...tallyClientEvents([]), total: SCAN_CAP, capped: true };
    const [tile] = buildFlows({ ...NO_FLOWS, clientEvents: { current: capped, previous: tallyClientEvents([]) }, flowLogs: null });
    expect(tile.reasons.at(-1)).toEqual({ key: "scanCapped", values: { count: SCAN_CAP } });
  });

  it("fn-flow: one tile per flow, alphabetical, success rate over the attempts, worst failing step named", () => {
    const flows = buildFlows({
      ...NO_FLOWS,
      clientEvents: null,
      flowLogs: {
        provisioning: { ok: 10, skipped: 0, failed: 0, rejected: 30, failedSteps: {} },
        invite: { ok: 20, skipped: 0, failed: 6, rejected: 0, failedSteps: { send: 5, lookup: 1 } },
        "signin.gate": { ok: 0, skipped: 0, failed: 0, rejected: 9, failedSteps: {} },
      },
    });
    expect(flows.map((f) => [f.key, f.values.flow])).toEqual([
      ["fn-flow", "invite"],
      ["fn-flow", "provisioning"],
      ["fn-flow", "signin.gate"],
    ]);
    expect(flows.every((f) => f.source === "cloudLogging")).toBe(true);
    expect(flows[0]).toMatchObject({
      status: "crit",
      value: { kind: "pct", rate: 20 / 26 },
      values: { flow: "invite", ok: 20, skipped: 0, failed: 6, rejected: 0 },
    });
    expect(flows[0].reasons).toEqual([
      { key: "fnFlowFailedMany", values: { count: 6, total: 26, limit: 5 } },
      { key: "logSample", values: undefined, text: "invite.send failed ×5" },
    ]);
    // 30 rejections are the gate doing its job: green, 100 % of the 10 attempts ok.
    expect(flows[1]).toMatchObject({ status: "ok", value: { kind: "pct", rate: 1 }, reasons: [] });
    // Only rejections: nothing to rate, headline "—", still green.
    expect(flows[2]).toMatchObject({ status: "ok", value: { kind: "none" } });
  });
});

// ── Product flows (flows.ts) ─────────────────────────────────────────────────

interface Filter {
  field: string;
  op: string;
  value: Date;
}
interface Seen {
  counts: Array<{ collection: string; filters: Filter[] }>;
  reads: Array<{ collection: string; filters: Filter[]; fields: string[]; limit: number | null }>;
}

/** Minimal Admin-SDK look-alike: where().where().count().get() and where().select().limit().get(). */
function makeDb(seen: Seen, data: Record<string, Array<Record<string, unknown>>>) {
  const rows = (collection: string, filters: Filter[]) =>
    (data[collection] ?? []).filter((d) =>
      filters.every((f) => {
        const v = d[f.field];
        if (!(v instanceof Date)) return false;
        return f.op === ">=" ? v.getTime() >= f.value.getTime() : v.getTime() < f.value.getTime();
      }),
    );
  const query = (collection: string, filters: Filter[] = [], fields: string[] = [], max: number | null = null) => ({
    where: (field: string, op: string, value: Date) => query(collection, [...filters, { field, op, value }], fields, max),
    select: (...f: string[]) => query(collection, filters, f, max),
    limit: (n: number) => query(collection, filters, fields, n),
    count: () => ({
      get: async () => {
        seen.counts.push({ collection, filters });
        return { data: () => ({ count: rows(collection, filters).length }) };
      },
    }),
    get: async () => {
      seen.reads.push({ collection, filters, fields, limit: max });
      const docs = rows(collection, filters)
        .slice(0, max ?? undefined)
        .map((d) => ({ get: (f: string) => d[f] }));
      return { docs };
    },
  });
  return { collection: (name: string) => query(name) };
}

const at = (ms: number) => new Date(ms);

describe("product flows — ranges", () => {
  it("previousRange ends where the window starts and has the same length; abandonRange shifts back 24 h", () => {
    expect(previousRange({ startMs: T0, endMs: T0 + 2 * HOUR })).toEqual({ startMs: T0 - 2 * HOUR, endMs: T0 });
    expect(abandonRange({ startMs: T0, endMs: T0 + HOUR })).toEqual({ startMs: T0 - ABANDON_GRACE_MS, endMs: T0 + HOUR - ABANDON_GRACE_MS });
    expect(ABANDON_GRACE_MS).toBe(24 * HOUR);
  });
});

describe("fetchProductFlowCounts", () => {
  const range = { startMs: T0, endMs: T0 + HOUR };
  const DAY = 24 * HOUR;

  it("counts each flow in the window and in the previous window with a single-field range", async () => {
    const seen: Seen = { counts: [], reads: [] };
    mockDb.db = makeDb(seen, {
      workout_logs: [
        // Completed inside the window (completed logs carry completedAt; started an hour before).
        { startedAt: at(T0 - HOUR + 1), completedAt: at(T0 + 10), status: "completed", prs: [{ exerciseId: "e1" }], progressive_overload: true },
        // Shortened with quick mode (#818): `quick_mode: true` on the wire from 2.4.0 (gc-fitness#1777).
        { startedAt: at(T0 + 5), completedAt: at(T0 + 20), status: "completed", prs: [], quick_mode: true },
        // Started in the window, still active (not yet abandoned: less than 24 h old).
        { startedAt: at(T0 + 30), status: "active" },
        // Previous window: two completed, one quick. The apps never write `false`; if one
        // ever did, it is not a quick workout.
        { startedAt: at(T0 - HOUR + 2), completedAt: at(T0 - HOUR + 30), status: "completed", prs: [], quick_mode: true },
        { startedAt: at(T0 - HOUR + 3), completedAt: at(T0 - HOUR + 31), status: "completed", prs: [], quick_mode: false },
        // Outside both windows.
        { startedAt: at(T0 - 3 * HOUR), completedAt: at(T0 - 3 * HOUR + 10), status: "completed" },
        // The shifted abandon window [T0 − 24 h, T0 + 1 h − 24 h): 3 starts, 2 still active.
        { startedAt: at(T0 - DAY + 1), status: "active" },
        { startedAt: at(T0 - DAY + 2), status: "active" },
        { startedAt: at(T0 - DAY + 3), completedAt: at(T0 - DAY + 40), status: "completed" },
      ],
      habit_logs: [{ loggedAt: at(T0 + 1) }, { loggedAt: at(T0 + 2), deleted: true }, { loggedAt: at(T0 - 1) }],
      nutrition_logs: [{ updatedAt: at(T0 + HOUR - 1) }, { updatedAt: at(T0 + HOUR) }],
      progress_photos: [{ createdAt: at(T0) }],
      users: [{ bodyWeightRecordedAt: at(T0 + 1) }, { bodyWeightRecordedAt: at(T0 - HOUR) }, { email: "no-weight@x.com" }],
      chats: [{ lastMessageAt: at(T0 + 1) }, { lastMessageAt: at(T0 + 2) }, { lastMessageAt: at(T0 - 2 * HOUR) }],
    });

    const c = await fetchProductFlowCounts(range);

    expect(c.workoutsCompleted).toEqual({ current: 2, previous: 2 });
    expect(c.workoutsStarted).toEqual({ current: 2, previous: 3 });
    expect(c.abandon).toEqual({ starts: 3, stillActive: 2, capped: false });
    expect(c.overload).toEqual({ completed: 2, withPr: 1, poMode: 1, capped: false });
    // 1 of 2 completed in the window was quick; 1 of 2 before (`quick_mode: false` is not quick).
    expect(c.quickWorkouts).toEqual({ current: 1, previous: 1, capped: false });
    // An untapped habit log keeps its doc (`deleted: true`): it still counts as a tap.
    expect(c.habitLogs).toEqual({ current: 2, previous: 1 });
    // `<` end: a doc exactly at endMs belongs to the next window.
    expect(c.nutritionDays).toEqual({ current: 1, previous: 0 });
    expect(c.progressPhotos).toEqual({ current: 1, previous: 0 });
    // A user without the mirror field is not in the range at all.
    expect(c.bodyWeightUsers).toEqual({ current: 1, previous: 1 });
    expect(c.activeChats).toEqual({ current: 2, previous: 0 });

    // 7 flows × 2 windows = 14 aggregate counts, each with exactly one range field (>= start, < end).
    expect(seen.counts).toHaveLength(14);
    for (const q of seen.counts) {
      expect(q.filters.map((f) => f.op)).toEqual([">=", "<"]);
      expect(new Set(q.filters.map((f) => f.field)).size).toBe(1);
    }
    const fieldsByCollection = Object.fromEntries(seen.counts.map((q) => [`${q.collection}.${q.filters[0].field}`, true]));
    expect(Object.keys(fieldsByCollection).sort()).toEqual([
      "chats.lastMessageAt",
      "habit_logs.loggedAt",
      "nutrition_logs.updatedAt",
      "progress_photos.createdAt",
      "users.bodyWeightRecordedAt",
      "workout_logs.completedAt",
      "workout_logs.startedAt",
    ]);
    // The previous window is [start − len, start).
    const previousHabits = seen.counts.find((q) => q.collection === "habit_logs" && q.filters[1].value.getTime() === T0);
    expect(previousHabits?.filters.map((f) => f.value.getTime())).toEqual([T0 - HOUR, T0]);

    // The three projections: status over the 24 h-shifted window; prs + PO flag + quick flag
    // over completed-in-window (one read for two tiles); quick flag over the previous window.
    expect(seen.reads).toHaveLength(3);
    const abandon = seen.reads.find((r) => r.fields.includes("status"));
    expect(abandon).toMatchObject({ collection: "workout_logs", fields: ["status"], limit: SCAN_CAP });
    expect(abandon?.filters.map((f) => [f.field, f.value.getTime()])).toEqual([
      ["startedAt", T0 - DAY],
      ["startedAt", T0 + HOUR - DAY],
    ]);
    const overload = seen.reads.find((r) => r.fields.includes("prs"));
    expect(overload).toMatchObject({ collection: "workout_logs", fields: ["prs", "progressive_overload", "quick_mode"], limit: SCAN_CAP });
    expect(overload?.filters.map((f) => [f.field, f.value.getTime()])).toEqual([
      ["completedAt", T0],
      ["completedAt", T0 + HOUR],
    ]);
    // The quick baseline is a projection over the PREVIOUS window on `completedAt` alone —
    // no `where("quick_mode", "==", true)`, which would need a composite index (gc-fitness#1777).
    const quickBefore = seen.reads.find((r) => r.fields.length === 1 && r.fields[0] === "quick_mode");
    expect(quickBefore).toMatchObject({ collection: "workout_logs", fields: ["quick_mode"], limit: SCAN_CAP });
    expect(quickBefore?.filters.map((f) => [f.field, f.value.getTime()])).toEqual([
      ["completedAt", T0 - HOUR],
      ["completedAt", T0],
    ]);
    expect(seen.reads.every((r) => r.filters.every((f) => f.field === "startedAt" || f.field === "completedAt"))).toBe(true);
  });

  it("flags the quick tile as capped when EITHER window hit SCAN_CAP", async () => {
    const seen: Seen = { counts: [], reads: [] };
    mockDb.db = makeDb(seen, {
      workout_logs: [
        { startedAt: at(T0 + 1), completedAt: at(T0 + 2), status: "completed", quick_mode: true },
        // Previous window: SCAN_CAP completed logs, 3 of them quick (the projection returns exactly the cap).
        ...Array.from({ length: SCAN_CAP }, (_, i) => ({
          startedAt: at(T0 - HOUR + 1),
          completedAt: at(T0 - HOUR + 2),
          status: "completed",
          ...(i < 3 ? { quick_mode: true } : {}),
        })),
      ],
    });
    const c = await fetchProductFlowCounts(range);
    expect(c.quickWorkouts).toEqual({ current: 1, previous: 3, capped: true });
    expect(c.overload.capped).toBe(false);
  });

  it("surfaces a failing query as a rejection (load-health turns it into a degraded row)", async () => {
    mockDb.db = {
      collection: () => ({
        where: () => ({
          where: () => ({
            count: () => ({ get: async () => Promise.reject(new Error("PERMISSION_DENIED")) }),
            select: () => ({ limit: () => ({ get: async () => ({ docs: [] }) }) }),
          }),
        }),
      }),
    };
    await expect(fetchProductFlowCounts(range)).rejects.toThrow("PERMISSION_DENIED");
  });
});

describe("tallies", () => {
  it("tallyOverload counts non-empty prs and progressive_overload === true, and flags the cap", () => {
    expect(tallyOverload([{ prs: [{}] }, { prs: [] }, { prs: undefined }, { prs: "x" }, { progressive_overload: true }, { progressive_overload: "true" }])).toEqual({
      completed: 6,
      withPr: 1,
      poMode: 1,
      capped: false,
    });
    expect(tallyOverload(Array.from({ length: SCAN_CAP }, () => ({ prs: [] }))).capped).toBe(true);
  });

  it("tallyQuickMode counts only the literal `true` (the apps never write `false`; a string is a bug, not a quick workout)", () => {
    expect(tallyQuickMode([{ quick_mode: true }, { quick_mode: false }, { quick_mode: "true" }, { quick_mode: 1 }, {}, { quick_mode: true }])).toEqual({
      count: 2,
      capped: false,
    });
    expect(tallyQuickMode([])).toEqual({ count: 0, capped: false });
    expect(tallyQuickMode(Array.from({ length: SCAN_CAP }, () => ({})))).toEqual({ count: 0, capped: true });
  });

  it("tallyAbandon counts only the literal `active` status", () => {
    expect(tallyAbandon(["active", "completed", "abandoned", undefined, "active"])).toEqual({ starts: 5, stillActive: 2, capped: false });
    expect(tallyAbandon([])).toEqual({ starts: 0, stillActive: 0, capped: false });
  });
});

describe("buildProductFlows — a morning where habits died and PR detection stopped", () => {
  const counts: ProductFlowCounts = {
    workoutsCompleted: { current: 48, previous: 50 },
    workoutsStarted: { current: 55, previous: 52 },
    abandon: { starts: 40, stillActive: 4, capped: false },
    overload: { completed: 48, withPr: 0, poMode: 7, capped: false },
    // Pre-2.4.0: no app writes `quick_mode` yet, so both windows are empty.
    quickWorkouts: { current: 0, previous: 0, capped: false },
    habitLogs: { current: 3, previous: 120 },
    nutritionDays: { current: 30, previous: 44 },
    progressPhotos: { current: 2, previous: 3 },
    bodyWeightUsers: { current: 0, previous: 0 },
    activeChats: { current: 12, previous: 11 },
  };

  it("colors each tile from its evaluator and carries the delta for the detail message", () => {
    const flows = buildProductFlows(counts);
    expect(flows.map((f) => f.key)).toEqual([
      "workouts",
      "workouts-abandoned",
      "progressive-overload",
      "quick-workouts",
      "habits",
      "nutrition",
      "progress-photos",
      "body-weight",
      "chat",
    ]);
    expect(flows.every((f) => f.source === "firestore")).toBe(true);
    const byKey = Object.fromEntries(flows.map((f) => [f.key, f]));

    expect(byKey.workouts).toMatchObject({ status: "ok", value: { kind: "count", n: 48 }, values: { current: 48, previous: 50, started: 55 } });
    expect(byKey.workouts.delta).toBeCloseTo(-0.04);
    expect(byKey["workouts-abandoned"]).toMatchObject({ status: "ok", value: { kind: "pct", rate: 0.1 }, values: { stillActive: 4, starts: 40 } });
    // 48 completed, none with a PR: the detector is dead, not the athletes.
    expect(byKey["progressive-overload"]).toMatchObject({ status: "crit", value: { kind: "pct", rate: 0 }, values: { withPr: 0, completed: 48, poMode: 7 } });
    expect(byKey["progressive-overload"].reasons.map((r) => r.key)).toEqual(["noPrsDetected"]);
    // No `quick_mode` anywhere yet (the field ships in 2.4.0): grey "—", never red; the detail
    // still names the denominator so the operator sees 0 of 48, not a dead tile.
    expect(byKey["quick-workouts"]).toMatchObject({
      status: "unknown",
      value: { kind: "none" },
      values: { current: 0, previous: 0, completed: 48 },
      delta: null,
      reasons: [{ key: "noFlowEvents" }],
    });
    // 120 → 3 is the write path breaking, red.
    expect(byKey.habits).toMatchObject({ status: "crit", value: { kind: "count", n: 3 } });
    expect(byKey.habits.delta).toBeCloseTo(-0.975);
    expect(byKey.habits.reasons[0]).toMatchObject({ key: "flowDrop", values: { count: 3, previous: 120 } });
    // 44 → 30 is 68 %: amber.
    expect(byKey.nutrition.status).toBe("warn");
    // 3 → 2 has no baseline: ok, not a trend.
    expect(byKey["progress-photos"]).toMatchObject({ status: "ok", delta: expect.any(Number) });
    // Nothing in either window: grey, headline "—", no delta.
    expect(byKey["body-weight"]).toMatchObject({ status: "unknown", value: { kind: "none" }, delta: null });
    expect(byKey.chat.status).toBe("ok");
  });

  it("notes a capped projection on the three sampled tiles", () => {
    const flows = buildProductFlows({
      ...counts,
      abandon: { starts: SCAN_CAP, stillActive: 10, capped: true },
      overload: { completed: SCAN_CAP, withPr: 400, poMode: 0, capped: true },
      quickWorkouts: { current: 120, previous: 130, capped: true },
    });
    const byKey = Object.fromEntries(flows.map((f) => [f.key, f]));
    expect(byKey["workouts-abandoned"].reasons).toEqual([{ key: "scanCapped", values: { count: SCAN_CAP } }]);
    expect(byKey["progressive-overload"].reasons).toEqual([{ key: "scanCapped", values: { count: SCAN_CAP } }]);
    // Healthy count AND a cap note: the status comes from the drop evaluator, the reason from the sample.
    expect(byKey["quick-workouts"]).toMatchObject({ status: "ok", value: { kind: "count", n: 120 }, reasons: [{ key: "scanCapped", values: { count: SCAN_CAP } }] });
  });

  it("quick workouts after 2.4.0: counts, carries the delta, and goes red when the marker stops landing", () => {
    const live = buildProductFlows({ ...counts, quickWorkouts: { current: 9, previous: 10, capped: false } });
    expect(live.find((f) => f.key === "quick-workouts")).toMatchObject({ status: "ok", value: { kind: "count", n: 9 }, values: { current: 9, previous: 10, completed: 48 } });
    expect(live.find((f) => f.key === "quick-workouts")?.delta).toBeCloseTo(-0.1);
    // 48 completed, 30 quick last window, 0 now: a build dropped the flag (or the rules reject it).
    const dead = buildProductFlows({ ...counts, quickWorkouts: { current: 0, previous: 30, capped: false } });
    expect(dead.find((f) => f.key === "quick-workouts")).toMatchObject({
      status: "crit",
      value: { kind: "count", n: 0 },
      delta: -1,
      reasons: [{ key: "flowDrop", values: { count: 0, previous: 30, delta: -1 } }],
    });
  });
});
