// Admin health dashboard (#566) — shared types.
//
// A "homemade Datadog": every tile is a Signal evaluated against a threshold
// into a Status. The readers (monitoring.ts, identity.ts, invites.ts,
// logging.ts) produce numbers; thresholds.ts turns them into colors; the page
// only renders. Keep the readers thin and the evaluation pure, so the colors
// are unit-testable without Google.

export type HealthWindow = "1h" | "24h" | "7d";

export const HEALTH_WINDOWS: readonly HealthWindow[] = ["1h", "24h", "7d"];

export function isHealthWindow(v: unknown): v is HealthWindow {
  return typeof v === "string" && (HEALTH_WINDOWS as readonly string[]).includes(v);
}

/** Window length in seconds and the sparkline bucket in seconds. */
export const WINDOW_SPEC: Record<HealthWindow, { seconds: number; bucketSeconds: number; label: string }> = {
  "1h": { seconds: 3_600, bucketSeconds: 300, label: "Última hora" },
  "24h": { seconds: 86_400, bucketSeconds: 3_600, label: "Últimas 24 h" },
  "7d": { seconds: 7 * 86_400, bucketSeconds: 6 * 3_600, label: "Últimos 7 días" },
};

/** Traffic-light status. `unknown` = no data / source unavailable, never a failure. */
export type HealthStatus = "ok" | "warn" | "crit" | "unknown";

/**
 * A reason is a message KEY plus raw numbers; the page translates and formats
 * it (`admin.health.reasons.<key>`). Keeping the evaluators language-free is
 * what lets the tests assert on keys and the UI stay bilingual.
 */
export interface Reason {
  key: string;
  values?: ReasonValues;
  /** Raw operator text (a log line) rendered as-is by the `logSample` key. */
  text?: string;
}

export interface ReasonValues {
  /** 0..1 rates, formatted as percentages by the page. */
  pct?: number;
  limitPct?: number;
  /** Milliseconds, formatted as "850 ms" / "1,2 s" by the page. */
  ms?: number;
  limitMs?: number;
  count?: number;
  total?: number;
  previous?: number;
  /** Signed change vs. the previous window as a ratio (−0.6 = "−60 %"), formatted by the page. */
  delta?: number;
  /** An absolute threshold the count was judged against (e.g. `clientErrors.crit`). */
  limit?: number;
  /** Distinct users affected (the «Relojes» tile, gc-fitness#1877). */
  users?: number;
  /** Milliseconds since an event, formatted as "hace 2 h" / "2 hr. ago" by the page. */
  agoMs?: number;
}

export interface SeriesPoint {
  /** Bucket start, epoch ms. */
  t: number;
  v: number;
}

export interface EndpointHealth {
  service: string;
  background: boolean;
  total: number;
  ok2xx: number;
  client4xx: number;
  server5xx: number;
  /** 0..1, 5xx over total. */
  errorRate: number;
  /** 0..1, 4xx over total (401/403 included: the API does not split them). */
  clientErrorRate: number;
  p50Ms: number | null;
  p95Ms: number | null;
  status: HealthStatus;
  reasons: Reason[];
  /** Requests per bucket, for the sparkline. */
  requests: SeriesPoint[];
  /** 5xx per bucket. */
  errors: SeriesPoint[];
}

export type FlowValue =
  | { kind: "pct"; rate: number }
  | { kind: "ratio"; a: number; b: number }
  | { kind: "count"; n: number }
  | { kind: "none" };

export type FlowSource = "inviteMarkers" | "identityToolkit" | "cloudRun" | "firestoreApi" | "cloudLogging" | "firestore";

export interface FlowHealth {
  /** Stable id; also the message key under `admin.health.flows.<key>`. */
  key: string;
  /** Values for the title/detail messages (e.g. `{platform}`, `{ok}`). */
  values: Record<string, string | number>;
  value: FlowValue;
  status: HealthStatus;
  reasons: Reason[];
  spark?: SeriesPoint[];
  source: FlowSource;
  /**
   * Product flows (flows.ts): signed change vs. the previous window as a ratio
   * (−0.6 = "−60 %"); `null` when the previous window had nothing to compare to.
   * The page formats it into the `{delta}` placeholder of the detail message.
   */
  delta?: number | null;
}

export interface HealthDashboardData {
  window: HealthWindow;
  generatedAt: number;
  rangeStart: number;
  rangeEnd: number;
  endpoints: EndpointHealth[];
  flows: FlowHealth[];
  /**
   * Product flows (workouts, habits, nutrition, photos, body weight, chat): what the
   * users actually did in the window vs. the previous one, read from Firestore with
   * aggregate counts (flows.ts). Empty when the reader failed (see `degraded`).
   */
  productFlows: FlowHealth[];
  /** Readers that failed (permission, quota). The page shows them; nothing throws. */
  degraded: Array<{ source: string; message: string }>;
}
