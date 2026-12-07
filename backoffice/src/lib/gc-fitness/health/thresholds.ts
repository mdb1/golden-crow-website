// Admin health dashboard (#566) — the threshold table and the pure evaluators.
//
// Industry defaults: availability ≥ 99.9 %, 5xx ≤ 0.1 %, p95 callable ≤ 1 s
// (amber) / 3 s (red), error rate amber at 1 %. Background work (triggers,
// schedules, audit fan-out) is not latency-sensitive: a 40 s Firestore trigger
// is normal, so it gets its own, relaxed latency bands.
//
// Everything here is pure. If a color on the page looks wrong, the bug is in
// this file or in a reader's numbers — never in the rendering.

import type { HealthStatus, Reason, ReasonValues } from "./types";

export const THRESHOLDS = {
  endpoint: {
    /** 5xx / total. */
    serverErrorWarn: 0.01,
    serverErrorCrit: 0.05,
    /** Below this many requests a rate is noise; status stays `ok`/`unknown`, never red. */
    minRequestsForRate: 20,
    /**
     * Callables run on Cloud Run with scale-to-zero: at our traffic (1–20 calls/day per
     * function) the p95 IS the cold start, ~1.1–1.6 s for a Node 22 instance. The first cut
     * (1 s / 3 s) painted every user-facing function amber on day one with nothing to fix.
     * 2 s says "a cold start plus a real query"; 5 s is what a coach notices as hung. Lower
     * these only after buying `minInstances` for the callables that matter.
     */
    callableP95WarnMs: 2_000,
    callableP95CritMs: 5_000,
    /** Triggers, schedules and sweeps: a weekly clean-up at 62 s is normal; 5 min is a hang. */
    backgroundP95WarnMs: 120_000,
    backgroundP95CritMs: 300_000,
    /**
     * Callables that send an email INSIDE the request (SMTP handshake + submit ≈ 1–2 s on top
     * of the cold start): coachAddClient, coachResendInvite. 2.5 s is what a successful send
     * looks like; 5 s / 15 s separate "slow SMTP" from "SMTP hung".
     */
    mailSendingP95WarnMs: 5_000,
    mailSendingP95CritMs: 15_000,
  },
  invites: {
    /** Any `skipped` in production is a config loss (#1762). */
    skippedCrit: 1,
    failedWarnRate: 0.02,
  },
  signIn: {
    failureWarnRate: 0.05,
    failureCritRate: 0.2,
    minAttempts: 5,
  },
  appleWeb: {
    /** Web-flow starts that never complete. */
    abandonCritRate: 0.8,
    minStarts: 5,
  },
  guestConversion: {
    /** Week-over-week drop. */
    dropWarnRate: 0.5,
    minUpgradesBaseline: 5,
  },
  firestoreDenied: {
    critRate: 0.001,
    minRequests: 100,
  },
} as const;

/**
 * Cloud Run service names are the lower-cased function export. Background work
 * is recognised by its naming conventions in `functions/src`: audit fan-out,
 * Firestore/Auth triggers (`on*`), stats dirtying, scheduled jobs.
 */
const BACKGROUND_PREFIXES = [
  "audit",
  "on",
  "clientstats",
  "compute",
  "send",
  "drain",
  "close",
  "aicoachon",
  "accountdeletion",
  "backup",
  "purge",
  "sweep",
  "expire",
  "mirror",
  "sync",
  // Scheduled housekeeping and the uptime probe (ops/uptimeWatch): a 60 s sweep is normal.
  "cleanup",
  "uptime",
  // The Corvo MCP server answers an LLM client's tool calls; its latency is the tool's
  // (Firestore scans, exports), not a tap-to-response budget.
  "mcpserver",
];

export function isBackgroundService(service: string): boolean {
  return BACKGROUND_PREFIXES.some((p) => service.startsWith(p));
}

/** Callables whose request includes an SMTP send (see `mailSendingP95*`). */
const MAIL_SENDING_SERVICES = new Set(["coachaddclient", "coachresendinvite"]);

export function isMailSendingService(service: string): boolean {
  return MAIL_SENDING_SERVICES.has(service);
}

/** The p95 band a service is judged against — background, mail-sending or plain callable. */
export function p95Band(service: string): { warnMs: number; critMs: number } {
  const t = THRESHOLDS.endpoint;
  if (isBackgroundService(service)) return { warnMs: t.backgroundP95WarnMs, critMs: t.backgroundP95CritMs };
  if (isMailSendingService(service)) return { warnMs: t.mailSendingP95WarnMs, critMs: t.mailSendingP95CritMs };
  return { warnMs: t.callableP95WarnMs, critMs: t.callableP95CritMs };
}

export function worst(...statuses: HealthStatus[]): HealthStatus {
  if (statuses.includes("crit")) return "crit";
  if (statuses.includes("warn")) return "warn";
  if (statuses.includes("ok")) return "ok";
  return "unknown";
}

export interface Evaluation {
  status: HealthStatus;
  reasons: Reason[];
}

export function evaluateEndpoint(input: {
  service: string;
  total: number;
  server5xx: number;
  p95Ms: number | null;
}): Evaluation {
  const t = THRESHOLDS.endpoint;
  const reasons: Reason[] = [];
  if (input.total === 0) return { status: "unknown", reasons: [{ key: "noTraffic" }] };
  let status: HealthStatus = "ok";
  const rate = input.server5xx / input.total;
  if (input.total >= t.minRequestsForRate) {
    if (rate >= t.serverErrorCrit) {
      status = "crit";
      reasons.push({ key: "serverErrorRate", values: { pct: rate, limitPct: t.serverErrorCrit } });
    } else if (rate >= t.serverErrorWarn) {
      status = "warn";
      reasons.push({ key: "serverErrorRate", values: { pct: rate, limitPct: t.serverErrorWarn } });
    }
  } else if (input.server5xx > 0) {
    // Too little traffic for a rate, but a 5xx is still a 5xx: amber, with the count.
    status = "warn";
    reasons.push({ key: "serverErrorsSmallSample", values: { count: input.server5xx, total: input.total } });
  }
  if (input.p95Ms != null) {
    const { warnMs, critMs } = p95Band(input.service);
    if (input.p95Ms >= critMs) {
      status = worst(status, "crit");
      reasons.push({ key: "p95", values: { ms: input.p95Ms, limitMs: critMs } });
    } else if (input.p95Ms >= warnMs) {
      status = worst(status, "warn");
      reasons.push({ key: "p95", values: { ms: input.p95Ms, limitMs: warnMs } });
    }
  }
  return { status, reasons };
}

export function evaluateInvites(input: { sent: number; skipped: number; failed: number }): Evaluation {
  const t = THRESHOLDS.invites;
  const total = input.sent + input.skipped + input.failed;
  if (total === 0) return { status: "unknown", reasons: [{ key: "noInvites" }] };
  const reasons: Reason[] = [];
  let status: HealthStatus = "ok";
  if (input.skipped >= t.skippedCrit) {
    status = "crit";
    reasons.push({ key: "invitesSkipped", values: { count: input.skipped } });
  }
  const failedRate = input.failed / total;
  if (failedRate > t.failedWarnRate) {
    status = worst(status, "warn");
    reasons.push({ key: "invitesFailed", values: { pct: failedRate, limitPct: t.failedWarnRate } });
  }
  return { status, reasons };
}

export function evaluateSignIn(input: { ok: number; failed: number }): Evaluation {
  const t = THRESHOLDS.signIn;
  const total = input.ok + input.failed;
  if (total === 0) return { status: "unknown", reasons: [{ key: "noSignIns" }] };
  if (total < t.minAttempts) {
    return input.failed > 0
      ? { status: "warn", reasons: [{ key: "signInSmallSample", values: { count: input.failed, total } }] }
      : { status: "ok", reasons: [] };
  }
  const rate = input.failed / total;
  if (rate >= t.failureCritRate) {
    return { status: "crit", reasons: [{ key: "signInFailRate", values: { pct: rate, limitPct: t.failureCritRate } }] };
  }
  if (rate >= t.failureWarnRate) {
    return { status: "warn", reasons: [{ key: "signInFailRate", values: { pct: rate, limitPct: t.failureWarnRate } }] };
  }
  return { status: "ok", reasons: [] };
}

export function evaluateAppleWeb(input: { starts: number; completions: number }): Evaluation {
  const t = THRESHOLDS.appleWeb;
  if (input.starts === 0) return { status: "unknown", reasons: [{ key: "noWebStarts" }] };
  const abandoned = Math.max(0, input.starts - input.completions) / input.starts;
  if (input.starts < t.minStarts) {
    // A handful of starts with no completion is not evidence either way: people do abandon
    // the Apple page. Say "not enough data" (grey), not amber; from `minStarts` on it IS a rate.
    return input.completions === 0
      ? { status: "unknown", reasons: [{ key: "webNoneCompletedSmallSample", values: { count: input.starts } }] }
      : { status: "ok", reasons: [] };
  }
  if (abandoned >= t.abandonCritRate) {
    return { status: "crit", reasons: [{ key: "webAbandoned", values: { pct: abandoned, limitPct: t.abandonCritRate } }] };
  }
  return { status: "ok", reasons: [] };
}

export function evaluateGuestConversion(input: {
  provisioned: number;
  upgraded: number;
  previousUpgraded: number;
}): Evaluation {
  const t = THRESHOLDS.guestConversion;
  if (input.provisioned === 0 && input.upgraded === 0) {
    return { status: "unknown", reasons: [{ key: "noGuests" }] };
  }
  if (input.previousUpgraded >= t.minUpgradesBaseline) {
    const drop = (input.previousUpgraded - input.upgraded) / input.previousUpgraded;
    if (drop > t.dropWarnRate) {
      return { status: "warn", reasons: [{ key: "guestDrop", values: { count: input.upgraded, previous: input.previousUpgraded } }] };
    }
  }
  return { status: "ok", reasons: [] };
}

export function evaluateFirestoreDenied(input: { total: number; denied: number }): Evaluation {
  const t = THRESHOLDS.firestoreDenied;
  if (input.total === 0) return { status: "unknown", reasons: [{ key: "noFirestore" }] };
  if (input.total < t.minRequests) {
    return input.denied > 0
      ? { status: "warn", reasons: [{ key: "deniedSmallSample", values: { count: input.denied, total: input.total } }] }
      : { status: "ok", reasons: [] };
  }
  const rate = input.denied / input.total;
  if (rate > t.critRate) return { status: "crit", reasons: [{ key: "deniedRate", values: { pct: rate, limitPct: t.critRate } }] };
  return { status: "ok", reasons: [] };
}

/** "98,2 %" / "98.2%" — locale-aware; tiny rates keep a second decimal (0,05 %). */
export function pct(rate: number, locale = "es", digits = 1): string {
  if (!Number.isFinite(rate)) return "—";
  const v = rate * 100;
  const d = v > 0 && v < 0.1 ? 2 : digits;
  return new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: d, maximumFractionDigits: d }).format(rate);
}

/** "850 ms" / "1,2 s" / "40 s". */
export function ms(value: number, locale = "es"): string {
  if (value >= 1_000) {
    const d = value >= 10_000 ? 0 : 1;
    return `${new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(value / 1_000)} s`;
  }
  return `${Math.round(value)} ms`;
}

/** Fill a Reason's numeric values with locale-formatted strings for the message. */
export function formatReasonValues(values: ReasonValues | undefined, locale: string): Record<string, string | number> {
  if (!values) return {};
  const out: Record<string, string | number> = {};
  if (values.pct != null) out.pct = pct(values.pct, locale);
  if (values.limitPct != null) out.limitPct = pct(values.limitPct, locale);
  if (values.ms != null) out.ms = ms(values.ms, locale);
  if (values.limitMs != null) out.limitMs = ms(values.limitMs, locale);
  if (values.count != null) out.count = values.count;
  if (values.total != null) out.total = values.total;
  if (values.previous != null) out.previous = values.previous;
  return out;
}
