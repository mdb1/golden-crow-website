// __tests__/health-thresholds.test.ts
//
// The colors of the admin health dashboard (#566) come from these pure
// evaluators. Each case is one of the incidents the dashboard exists for.

import {
  ago,
  evaluateAppleWeb,
  evaluateClientErrors,
  evaluateEndpoint,
  evaluateFirestoreDenied,
  evaluateFlowDrop,
  evaluateFunctionFlow,
  evaluateGuestConversion,
  evaluateInvites,
  evaluateProgressiveOverload,
  evaluateSignIn,
  evaluateWatch,
  evaluateWorkoutAbandon,
  formatReasonValues,
  isBackgroundService,
  ms,
  p95Band,
  pct,
  signedPct,
  THRESHOLDS,
  worst,
} from "@/lib/gc-fitness/health/thresholds";

describe("evaluateEndpoint", () => {
  it("is unknown with no traffic (never red for silence)", () => {
    expect(evaluateEndpoint({ service: "coachaddclient", total: 0, server5xx: 0, p95Ms: null })).toEqual({
      status: "unknown",
      reasons: [{ key: "noTraffic" }],
    });
  });

  it("goes amber at 1 % 5xx and red at 5 %", () => {
    expect(evaluateEndpoint({ service: "coachaddclient", total: 1000, server5xx: 10, p95Ms: 200 }).status).toBe("warn");
    expect(evaluateEndpoint({ service: "coachaddclient", total: 1000, server5xx: 50, p95Ms: 200 }).status).toBe("crit");
    expect(evaluateEndpoint({ service: "coachaddclient", total: 1000, server5xx: 9, p95Ms: 200 }).status).toBe("ok");
  });

  it("flags a 5xx on a tiny sample as amber with the count, not as a rate", () => {
    const ev = evaluateEndpoint({ service: "upgradeguestaccount", total: 3, server5xx: 1, p95Ms: 100 });
    expect(ev.status).toBe("warn");
    expect(ev.reasons).toEqual([{ key: "serverErrorsSmallSample", values: { count: 1, total: 3 } }]);
  });

  it("holds callables to 2 s / 5 s p95 but background work to 120 s / 300 s", () => {
    // 1.4 s is a cold start: the normal p95 of a function called 4 times a day.
    expect(evaluateEndpoint({ service: "provisionguest", total: 100, server5xx: 0, p95Ms: 1_400 }).status).toBe("ok");
    expect(evaluateEndpoint({ service: "provisionguest", total: 100, server5xx: 0, p95Ms: 2_500 }).status).toBe("warn");
    expect(evaluateEndpoint({ service: "provisionguest", total: 100, server5xx: 0, p95Ms: 5_500 }).status).toBe("crit");
    // aicoachonmessage is a Firestore trigger that waits on an LLM: 39 s is its normal p95.
    expect(evaluateEndpoint({ service: "aicoachonmessage", total: 100, server5xx: 0, p95Ms: 39_000 }).status).toBe("ok");
    // cleanupinactiveguests is a weekly sweep: 62 s is fine, 3 minutes is worth a look, 6 is a hang.
    expect(evaluateEndpoint({ service: "cleanupinactiveguests", total: 7, server5xx: 0, p95Ms: 62_000 }).status).toBe("ok");
    expect(evaluateEndpoint({ service: "cleanupinactiveguests", total: 7, server5xx: 0, p95Ms: 180_000 }).status).toBe("warn");
    expect(evaluateEndpoint({ service: "cleanupinactiveguests", total: 7, server5xx: 0, p95Ms: 360_000 }).status).toBe("crit");
    expect(evaluateEndpoint({ service: "auditusers", total: 100, server5xx: 0, p95Ms: 2_000 }).status).toBe("ok");
  });

  it("p95Band picks the band the table and the summary tile both use", () => {
    expect(p95Band("coachattention")).toEqual({ warnMs: 2_000, critMs: 5_000 });
    expect(p95Band("coachresendinvite")).toEqual({ warnMs: 5_000, critMs: 15_000 });
    expect(p95Band("cleanupinactiveguests")).toEqual({ warnMs: 120_000, critMs: 300_000 });
  });

  it("gives mail-sending callables room for the SMTP round-trip", () => {
    // A successful coachResendInvite is ~2.5 s: cold start + SMTP handshake + submit.
    expect(evaluateEndpoint({ service: "coachresendinvite", total: 5, server5xx: 0, p95Ms: 2_500 }).status).toBe("ok");
    expect(evaluateEndpoint({ service: "coachaddclient", total: 5, server5xx: 0, p95Ms: 6_000 }).status).toBe("warn");
    expect(evaluateEndpoint({ service: "coachaddclient", total: 5, server5xx: 0, p95Ms: 16_000 }).status).toBe("crit");
    // The same 2.5 s on a plain callable is still amber.
    expect(evaluateEndpoint({ service: "coachattention", total: 5, server5xx: 0, p95Ms: 2_500 }).status).toBe("warn");
  });

  it("combines error rate and latency, keeping the worst", () => {
    const ev = evaluateEndpoint({ service: "coachattention", total: 1000, server5xx: 10, p95Ms: 5_500 });
    expect(ev.status).toBe("crit");
    expect(ev.reasons.map((r) => r.key)).toEqual(["serverErrorRate", "p95"]);
  });
});

describe("isBackgroundService", () => {
  it("recognises the functions naming conventions", () => {
    expect(isBackgroundService("auditworkouttemplates")).toBe(true);
    expect(isBackgroundService("onworkoutloglastworkout")).toBe(true);
    expect(isBackgroundService("clientstatsdirtyhabits")).toBe(true);
    expect(isBackgroundService("sendrecapnotifications")).toBe(true);
    expect(isBackgroundService("cleanupinactiveguests")).toBe(true);
    expect(isBackgroundService("uptimewatch")).toBe(true);
    expect(isBackgroundService("mcpserver")).toBe(true);
    expect(isBackgroundService("coachresendinvite")).toBe(false);
    expect(isBackgroundService("upgradeguestaccount")).toBe(false);
  });
});

describe("evaluateInvites — the #1762 incident", () => {
  it("is red the moment one invite is skipped (no SMTP in production)", () => {
    const ev = evaluateInvites({ sent: 0, skipped: 7, failed: 0 });
    expect(ev.status).toBe("crit");
    expect(ev.reasons).toEqual([{ key: "invitesSkipped", values: { count: 7 } }]);
  });

  it("is amber above 2 % failed, ok otherwise, unknown with nothing to count", () => {
    expect(evaluateInvites({ sent: 97, skipped: 0, failed: 3 }).status).toBe("warn");
    expect(evaluateInvites({ sent: 99, skipped: 0, failed: 1 }).status).toBe("ok");
    expect(evaluateInvites({ sent: 0, skipped: 0, failed: 0 }).status).toBe("unknown");
  });
});

describe("evaluateSignIn", () => {
  it("needs a minimum sample before a rate goes red", () => {
    expect(evaluateSignIn({ ok: 2, failed: 1 }).status).toBe("warn");
    expect(evaluateSignIn({ ok: 3, failed: 0 }).status).toBe("ok");
    expect(evaluateSignIn({ ok: 80, failed: 20 }).status).toBe("crit");
    expect(evaluateSignIn({ ok: 94, failed: 6 }).status).toBe("warn");
    expect(evaluateSignIn({ ok: 0, failed: 0 }).status).toBe("unknown");
  });
});

describe("evaluateAppleWeb — the #1761 incident", () => {
  it("is red when 80 %+ of web-flow starts never complete", () => {
    const ev = evaluateAppleWeb({ starts: 24, completions: 0 });
    expect(ev.status).toBe("crit");
    expect(ev.reasons[0]).toMatchObject({ key: "webAbandoned", values: { pct: 1 } });
  });

  it("is grey (not enough data) on a small sample with zero completions, ok when some complete", () => {
    expect(evaluateAppleWeb({ starts: 3, completions: 0 }).status).toBe("unknown");
    expect(evaluateAppleWeb({ starts: 3, completions: 1 }).status).toBe("ok");
    expect(evaluateAppleWeb({ starts: 20, completions: 10 }).status).toBe("ok");
    expect(evaluateAppleWeb({ starts: 0, completions: 0 }).status).toBe("unknown");
  });
});

describe("evaluateGuestConversion", () => {
  it("is amber on a > 50 % week-over-week drop with a real baseline", () => {
    expect(evaluateGuestConversion({ provisioned: 10, upgraded: 1, previousUpgraded: 6 }).status).toBe("warn");
    expect(evaluateGuestConversion({ provisioned: 10, upgraded: 4, previousUpgraded: 6 }).status).toBe("ok");
    // A baseline of 2 is noise, not a trend.
    expect(evaluateGuestConversion({ provisioned: 10, upgraded: 0, previousUpgraded: 2 }).status).toBe("ok");
    expect(evaluateGuestConversion({ provisioned: 0, upgraded: 0, previousUpgraded: 0 }).status).toBe("unknown");
  });
});

describe("evaluateFirestoreDenied", () => {
  it("is red above 0.1 % PERMISSION_DENIED once there is enough traffic", () => {
    expect(evaluateFirestoreDenied({ total: 10_000, denied: 11 }).status).toBe("crit");
    expect(evaluateFirestoreDenied({ total: 10_000, denied: 10 }).status).toBe("ok");
    expect(evaluateFirestoreDenied({ total: 50, denied: 1 }).status).toBe("warn");
    expect(evaluateFirestoreDenied({ total: 0, denied: 0 }).status).toBe("unknown");
  });
});

describe("evaluateFlowDrop — product flows vs. the previous window", () => {
  it("is ok when the count holds, amber at ≤ 70 %, red at ≤ 40 % of the previous window", () => {
    expect(evaluateFlowDrop({ current: 95, previous: 100 }).status).toBe("ok");
    expect(evaluateFlowDrop({ current: 71, previous: 100 }).status).toBe("ok");
    expect(evaluateFlowDrop({ current: 70, previous: 100 })).toEqual({
      status: "warn",
      reasons: [{ key: "flowDrop", values: { count: 70, previous: 100, delta: -0.3 } }],
    });
    expect(evaluateFlowDrop({ current: 40, previous: 100 }).status).toBe("crit");
    // The 2026-12-07 shape of a broken write path: a hundred yesterday, none today.
    const dead = evaluateFlowDrop({ current: 0, previous: 100 });
    expect(dead.status).toBe("crit");
    expect(dead.reasons[0]).toMatchObject({ key: "flowDrop", values: { count: 0, previous: 100, delta: -1 } });
  });

  it("never colors a small baseline: 19 → 2 is ok, nothing at all is grey", () => {
    expect(evaluateFlowDrop({ current: 2, previous: 19 })).toEqual({ status: "ok", reasons: [] });
    expect(evaluateFlowDrop({ current: 0, previous: 5 }).status).toBe("ok");
    expect(evaluateFlowDrop({ current: 3, previous: 0 }).status).toBe("ok");
    expect(evaluateFlowDrop({ current: 0, previous: 0 })).toEqual({ status: "unknown", reasons: [{ key: "noFlowEvents" }] });
    // Exactly at the baseline the rule applies.
    expect(evaluateFlowDrop({ current: 8, previous: THRESHOLDS.productFlow.minBaseline }).status).toBe("crit");
  });

  it("quick workouts (gc-fitness#1777) before 2.4.0 ships: no marker anywhere is grey, the first ones are ok, a real drop is red", () => {
    // The apps start writing `quick_mode: true` in 2.4.0; until then both windows are 0.
    expect(evaluateFlowDrop({ current: 0, previous: 0 })).toEqual({ status: "unknown", reasons: [{ key: "noFlowEvents" }] });
    // The first release day: a few quick workouts and no baseline — ok, not a trend.
    expect(evaluateFlowDrop({ current: 4, previous: 0 })).toEqual({ status: "ok", reasons: [] });
    // A build that lost the flag after a week of 30/day: red, with the drop spelled out.
    expect(evaluateFlowDrop({ current: 0, previous: 30 })).toEqual({
      status: "crit",
      reasons: [{ key: "flowDrop", values: { count: 0, previous: 30, delta: -1 } }],
    });
  });
});

describe("evaluateWorkoutAbandon", () => {
  it("is amber from 25 % and red from 50 % of starts never finished, with ≥ 10 starts", () => {
    expect(evaluateWorkoutAbandon({ starts: 40, stillActive: 4 }).status).toBe("ok");
    expect(evaluateWorkoutAbandon({ starts: 40, stillActive: 10 })).toEqual({
      status: "warn",
      reasons: [{ key: "workoutsAbandoned", values: { pct: 0.25, limitPct: 0.25 } }],
    });
    expect(evaluateWorkoutAbandon({ starts: 40, stillActive: 20 }).status).toBe("crit");
    expect(evaluateWorkoutAbandon({ starts: 40, stillActive: 20 }).reasons[0].values).toEqual({ pct: 0.5, limitPct: 0.5 });
  });

  it("stays ok on a small sample (with the count as a note) and grey with no starts", () => {
    expect(evaluateWorkoutAbandon({ starts: 9, stillActive: 9 })).toEqual({
      status: "ok",
      reasons: [{ key: "abandonedSmallSample", values: { count: 9, total: 9 } }],
    });
    expect(evaluateWorkoutAbandon({ starts: 5, stillActive: 0 })).toEqual({ status: "ok", reasons: [] });
    expect(evaluateWorkoutAbandon({ starts: 0, stillActive: 0 })).toEqual({ status: "unknown", reasons: [{ key: "noWorkoutStarts" }] });
  });
});

describe("evaluateProgressiveOverload — the PR share of completed workouts", () => {
  it("is red at 0 % (detector dead), amber under 5 %, ok above, once there are ≥ 30 completed logs", () => {
    expect(evaluateProgressiveOverload({ completed: 100, withPr: 20 })).toEqual({ status: "ok", reasons: [] });
    expect(evaluateProgressiveOverload({ completed: 100, withPr: 5 }).status).toBe("ok");
    expect(evaluateProgressiveOverload({ completed: 100, withPr: 4 })).toEqual({
      status: "warn",
      reasons: [{ key: "lowPrShare", values: { pct: 0.04, limitPct: 0.05 } }],
    });
    expect(evaluateProgressiveOverload({ completed: 100, withPr: 0 })).toEqual({
      status: "crit",
      reasons: [{ key: "noPrsDetected", values: { total: 100 } }],
    });
    expect(evaluateProgressiveOverload({ completed: 30, withPr: 0 }).status).toBe("crit");
  });

  it("is informational below 30 completed logs and grey with none", () => {
    expect(evaluateProgressiveOverload({ completed: 29, withPr: 0 })).toEqual({
      status: "ok",
      reasons: [{ key: "prShareSmallSample", values: { count: 0, total: 29 } }],
    });
    expect(evaluateProgressiveOverload({ completed: 0, withPr: 0 })).toEqual({ status: "unknown", reasons: [{ key: "noCompletedWorkouts" }] });
  });
});

describe("evaluateClientErrors — failures the apps report (gc-fitness#1765)", () => {
  it("is green at zero, amber from the first one, red from ten", () => {
    expect(evaluateClientErrors({ total: 0 })).toEqual({ status: "ok", reasons: [] });
    expect(evaluateClientErrors({ total: 1 })).toEqual({ status: "warn", reasons: [{ key: "clientErrors", values: { count: 1 } }] });
    expect(evaluateClientErrors({ total: 9 }).status).toBe("warn");
    expect(evaluateClientErrors({ total: 10 })).toEqual({
      status: "crit",
      reasons: [{ key: "clientErrorsCrit", values: { count: 10, limit: THRESHOLDS.clientErrors.critCount } }],
    });
    expect(evaluateClientErrors({ total: 250 }).status).toBe("crit");
  });
});

describe("evaluateWatch — «Relojes» per platform (gc-fitness#1877)", () => {
  it("grey with nothing, green with successes only, amber on any failure, red from critUsers distinct users", () => {
    expect(evaluateWatch({ failures: 0, informational: 0, users: 0 })).toEqual({ status: "unknown", reasons: [{ key: "noWatchEvents" }] });
    expect(evaluateWatch({ failures: 0, informational: 37, users: 0 })).toEqual({ status: "ok", reasons: [] });
    expect(evaluateWatch({ failures: 1, informational: 0, users: 1 })).toEqual({ status: "warn", reasons: [{ key: "watchFailures", values: { count: 1, users: 1 } }] });
    // One user whose finish retried twenty times is still one person: amber.
    expect(evaluateWatch({ failures: 20, informational: 5, users: 1 }).status).toBe("warn");
    expect(evaluateWatch({ failures: 2, informational: 0, users: 2 }).status).toBe("warn");
    expect(THRESHOLDS.watch.critUsers).toBe(3);
    expect(evaluateWatch({ failures: 3, informational: 40, users: 3 })).toEqual({
      status: "crit",
      reasons: [{ key: "watchFailuresCrit", values: { count: 3, users: 3, limit: 3 } }],
    });
  });
});

describe("evaluateFunctionFlow — the functions flow log (gc-fitness#1765)", () => {
  it("is grey with no lines and green when every step is ok", () => {
    expect(evaluateFunctionFlow({ ok: 0, skipped: 0, failed: 0, rejected: 0 })).toEqual({ status: "unknown", reasons: [{ key: "noFlowEvents" }] });
    expect(evaluateFunctionFlow({ ok: 40, skipped: 0, failed: 0, rejected: 0 })).toEqual({ status: "ok", reasons: [] });
  });

  it("rejected alone is the expected refusal: informational, green", () => {
    expect(evaluateFunctionFlow({ ok: 0, skipped: 0, failed: 0, rejected: 12 })).toEqual({ status: "ok", reasons: [] });
    expect(evaluateFunctionFlow({ ok: 3, skipped: 0, failed: 0, rejected: 12 }).status).toBe("ok");
  });

  it("a skipped step is amber — the 200-with-skipped class (#1762)", () => {
    expect(evaluateFunctionFlow({ ok: 20, skipped: 2, failed: 0, rejected: 0 })).toEqual({
      status: "warn",
      reasons: [{ key: "fnFlowSkipped", values: { count: 2, total: 22 } }],
    });
  });

  it("a few failures are amber; five, or a fifth of a real sample, are red", () => {
    expect(evaluateFunctionFlow({ ok: 30, skipped: 0, failed: 1, rejected: 0 })).toEqual({
      status: "warn",
      reasons: [{ key: "fnFlowFailed", values: { count: 1, total: 31 } }],
    });
    // 1 of 2: 50 % but below minAttemptsForRate — amber, not red, on a sample of two.
    expect(evaluateFunctionFlow({ ok: 1, skipped: 0, failed: 1, rejected: 0 }).status).toBe("warn");
    expect(evaluateFunctionFlow({ ok: 100, skipped: 0, failed: 5, rejected: 0 })).toEqual({
      status: "crit",
      reasons: [{ key: "fnFlowFailedMany", values: { count: 5, total: 105, limit: THRESHOLDS.functionFlow.failedCritCount } }],
    });
    expect(evaluateFunctionFlow({ ok: 8, skipped: 0, failed: 2, rejected: 0 })).toEqual({
      status: "crit",
      reasons: [{ key: "fnFlowFailedRate", values: { count: 2, total: 10, pct: 0.2, limitPct: THRESHOLDS.functionFlow.failedCritRate } }],
    });
  });

  it("failed and skipped together: red from the failures, both reasons listed", () => {
    const ev = evaluateFunctionFlow({ ok: 10, skipped: 3, failed: 6, rejected: 4 });
    expect(ev.status).toBe("crit");
    expect(ev.reasons.map((r) => r.key)).toEqual(["fnFlowFailedMany", "fnFlowSkipped"]);
  });
});

describe("formatting", () => {
  it("signedPct shows the sign, no decimals, and a dash without a baseline", () => {
    expect(signedPct(-0.6, "en")).toBe("-60%");
    expect(signedPct(0.125, "en")).toBe("+13%");
    expect(signedPct(0, "en")).toBe("0%");
    expect(signedPct(null, "en")).toBe("—");
    expect(signedPct(-0.6, "es")).toMatch(/^-60\s?%$/);
    expect(formatReasonValues({ delta: -0.3 }, "en")).toEqual({ delta: "-30%" });
  });

  it("worst() orders crit > warn > ok > unknown", () => {
    expect(worst("ok", "warn", "crit")).toBe("crit");
    expect(worst("unknown", "ok")).toBe("ok");
    expect(worst()).toBe("unknown");
    expect(worst("unknown", "warn")).toBe("warn");
  });

  it("pct keeps a second decimal for tiny rates and follows the locale", () => {
    expect(pct(0.0005, "en")).toBe("0.05%");
    expect(pct(0.982, "en")).toBe("98.2%");
    expect(pct(0.982, "es")).toMatch(/98,2\s?%/);
    expect(pct(Number.NaN)).toBe("—");
  });

  it("ms switches to seconds at 1 s", () => {
    expect(ms(850, "en")).toBe("850 ms");
    expect(ms(1_234, "en")).toBe("1.2 s");
    expect(ms(39_554, "en")).toBe("40 s");
  });

  it("formatReasonValues formats rates and durations and passes counts through", () => {
    expect(formatReasonValues({ pct: 0.05, limitPct: THRESHOLDS.endpoint.serverErrorCrit, ms: 1_500, count: 3 }, "en")).toEqual({
      pct: "5.0%",
      limitPct: "5.0%",
      ms: "1.5 s",
      count: 3,
    });
    expect(formatReasonValues(undefined, "en")).toEqual({});
    expect(formatReasonValues({ count: 12, limit: 10 }, "en")).toEqual({ count: 12, limit: 10 });
    expect(formatReasonValues({ count: 4, users: 2, agoMs: 2 * 3_600_000 }, "es")).toEqual({ count: 4, users: 2, ago: "hace 2 h" });
  });

  it("ago says how long since, in minutes, hours (< 48 h) or days", () => {
    expect(ago(30_000, "es")).toBe("hace 1 min");
    expect(ago(5 * 60_000, "es")).toBe("hace 5 min");
    expect(ago(2 * 3_600_000, "es")).toBe("hace 2 h");
    expect(ago(2 * 3_600_000, "en")).toBe("2 hr. ago");
    expect(ago(47 * 3_600_000, "es")).toBe("hace 47 h");
    expect(ago(3 * 86_400_000, "en")).toBe("3 days ago");
    expect(ago(-5, "es")).toBe("hace 1 min");
    expect(ago(Number.NaN)).toBe("—");
  });
});
