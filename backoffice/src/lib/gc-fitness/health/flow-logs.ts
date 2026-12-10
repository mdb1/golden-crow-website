// Admin health dashboard (#566) — the Cloud Functions FLOW log (gc-fitness#1765).
//
// Every function step that matters logs ONE structured line:
//
//   jsonPayload: { flow: "invite", step: "send", outcome: "ok"|"skipped"|"failed"|"rejected",
//                  message: "[flow] invite.send skipped", ... }
//
// `ok` is the step doing its job; `skipped` is a precondition that did not hold (no SMTP,
// no push token, a quota) — the failure class an endpoint reports as 200 (#1762);
// `failed` is a thrown step; `rejected` is the function refusing on purpose ("account
// not provisioned") — expected traffic, informational on its own. The reader folds the
// lines per flow × outcome; `evaluateFunctionFlow` (thresholds.ts) colors each flow.
//
// Same API, quota and paging as logging.ts (Logging API: 60 reads/min; ≤ 5 pages of 500).

export type FlowOutcome = "ok" | "skipped" | "failed" | "rejected";

export const FLOW_OUTCOMES: readonly FlowOutcome[] = ["ok", "skipped", "failed", "rejected"];

export interface FlowOutcomeCounts {
  ok: number;
  skipped: number;
  failed: number;
  rejected: number;
  /** `step` of each `failed` line, counted — the tile names the worst one. */
  failedSteps: Record<string, number>;
}

/** Per flow (`signin`, `provisioning`, `invite`…). */
export type FlowLogTally = Record<string, FlowOutcomeCounts>;

export interface RawFlowEntry {
  timestamp?: string;
  severity?: string;
  resource?: { labels?: Record<string, string> };
  jsonPayload?: { flow?: unknown; step?: unknown; outcome?: unknown; message?: unknown } & Record<string, unknown>;
}

function isOutcome(v: unknown): v is FlowOutcome {
  return typeof v === "string" && (FLOW_OUTCOMES as readonly string[]).includes(v);
}

/** PURE: fold the entries per flow × outcome. Lines without a string `flow` or a known `outcome` are ignored. */
export function tallyFlowLogs(entries: RawFlowEntry[]): FlowLogTally {
  const out: FlowLogTally = {};
  for (const e of entries) {
    const flow = e.jsonPayload?.flow;
    const outcome = e.jsonPayload?.outcome;
    if (typeof flow !== "string" || flow.length === 0 || !isOutcome(outcome)) continue;
    const row = (out[flow] ??= { ok: 0, skipped: 0, failed: 0, rejected: 0, failedSteps: {} });
    row[outcome] += 1;
    if (outcome === "failed") {
      const step = typeof e.jsonPayload?.step === "string" && e.jsonPayload.step ? e.jsonPayload.step : "?";
      row.failedSteps[step] = (row.failedSteps[step] ?? 0) + 1;
    }
  }
  return out;
}

export async function fetchFlowLogs(token: string, projectId: string, range: { startMs: number; endMs: number }): Promise<FlowLogTally> {
  const entries: RawFlowEntry[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 5; page++) {
    const res = await fetch("https://logging.googleapis.com/v2/entries:list", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        resourceNames: [`projects/${projectId}`],
        filter:
          `jsonPayload.flow:* AND resource.type="cloud_run_revision"` +
          ` AND timestamp>="${new Date(range.startMs).toISOString()}"` +
          ` AND timestamp<"${new Date(range.endMs).toISOString()}"`,
        orderBy: "timestamp desc",
        pageSize: 500,
        ...(pageToken ? { pageToken } : {}),
      }),
    });
    const body = (await res.json()) as { entries?: RawFlowEntry[]; nextPageToken?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`logging ${res.status}: ${body.error?.message ?? "request failed"}`);
    entries.push(...(body.entries ?? []));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return tallyFlowLogs(entries);
}
