// Admin health dashboard (#566) — Cloud Logging reader: ERROR+ entries per
// Cloud Run service (OOM, timeouts, unhandled rejections — the failures that
// never become a 5xx because the request was already answered).

export interface ErrorLogSummary {
  byService: Record<string, number>;
  sample: Array<{ service: string; severity: string; text: string; at: string }>;
}

interface RawEntry {
  timestamp?: string;
  severity?: string;
  resource?: { labels?: Record<string, string> };
  textPayload?: string;
  jsonPayload?: { message?: string; msg?: string } & Record<string, unknown>;
}

export function summarizeErrorEntries(entries: RawEntry[]): ErrorLogSummary {
  const byService: Record<string, number> = {};
  const sample: ErrorLogSummary["sample"] = [];
  for (const e of entries) {
    const service = e.resource?.labels?.service_name ?? "?";
    byService[service] = (byService[service] ?? 0) + 1;
    if (sample.length < 12) {
      const text = e.textPayload ?? e.jsonPayload?.message ?? e.jsonPayload?.msg ?? JSON.stringify(e.jsonPayload ?? {});
      sample.push({ service, severity: e.severity ?? "ERROR", text: String(text).slice(0, 240), at: e.timestamp ?? "" });
    }
  }
  return { byService, sample };
}

export async function fetchErrorLogs(
  token: string,
  projectId: string,
  range: { startMs: number; endMs: number },
): Promise<ErrorLogSummary> {
  const entries: RawEntry[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 5; page++) {
    const res = await fetch("https://logging.googleapis.com/v2/entries:list", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        resourceNames: [`projects/${projectId}`],
        filter:
          `severity>=ERROR AND resource.type="cloud_run_revision"` +
          ` AND timestamp>="${new Date(range.startMs).toISOString()}"` +
          ` AND timestamp<"${new Date(range.endMs).toISOString()}"`,
        orderBy: "timestamp desc",
        pageSize: 200,
        ...(pageToken ? { pageToken } : {}),
      }),
    });
    const body = (await res.json()) as { entries?: RawEntry[]; nextPageToken?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`logging ${res.status}: ${body.error?.message ?? "request failed"}`);
    entries.push(...(body.entries ?? []));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return summarizeErrorEntries(entries);
}
