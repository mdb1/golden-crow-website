// __tests__/health-readers.test.ts
//
// The pure half of the health dashboard readers (#566): turning recorded
// Google API responses into our rows. Fixtures are trimmed real responses from
// gcfitness-3476b (2026-12-07).

import { buildEndpointHealth } from "@/lib/gc-fitness/health/endpoints";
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
    });
    const byKey = Object.fromEntries(flows.map((f) => [f.key, f]));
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
