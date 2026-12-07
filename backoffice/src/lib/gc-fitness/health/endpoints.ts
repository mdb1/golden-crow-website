// Admin health dashboard (#566) — one row per Cloud Run service (= one v2
// Cloud Function). Counts by response-code class drive the error rate; the
// latency distribution gives p50/p95 over the whole window.

import { addSeries, fillBuckets, listTimeSeries, sum, type MonitoringSeries } from "./monitoring";
import { evaluateEndpoint, isBackgroundService } from "./thresholds";
import type { EndpointHealth, SeriesPoint } from "./types";

const RUN_REVISION = 'resource.type="cloud_run_revision"';

export interface EndpointRawInputs {
  /** request_count, grouped by service_name + response_code_class, bucketed. */
  counts: MonitoringSeries[];
  /** request_latencies p50 over the window, grouped by service_name. */
  p50: MonitoringSeries[];
  /** request_latencies p95 over the window, grouped by service_name. */
  p95: MonitoringSeries[];
  startMs: number;
  endMs: number;
  bucketMs: number;
}

/** PURE: fold the three Monitoring responses into one row per service. */
export function buildEndpointHealth(input: EndpointRawInputs): EndpointHealth[] {
  const byService = new Map<string, { classes: Map<string, SeriesPoint[]> }>();
  for (const s of input.counts) {
    const service = s.labels.service_name ?? "?";
    const cls = s.labels.response_code_class ?? "other";
    const entry = byService.get(service) ?? { classes: new Map() };
    entry.classes.set(cls, addSeries(entry.classes.get(cls) ?? [], s.points));
    byService.set(service, entry);
  }
  const latency = (series: MonitoringSeries[]) => {
    const m = new Map<string, number>();
    for (const s of series) {
      const service = s.labels.service_name ?? "?";
      // One point per window (alignment = window); several revisions → the reducer already took the max.
      const v = s.points.length ? s.points[s.points.length - 1].v : null;
      if (v != null) m.set(service, Math.max(m.get(service) ?? 0, v));
    }
    return m;
  };
  const p50 = latency(input.p50);
  const p95 = latency(input.p95);

  const rows: EndpointHealth[] = [];
  for (const [service, { classes }] of byService) {
    const count = (cls: string) => sum(classes.get(cls) ?? []);
    const ok2xx = count("2xx");
    const client4xx = count("4xx");
    const server5xx = count("5xx");
    const total = [...classes.values()].reduce((acc, pts) => acc + sum(pts), 0);
    const requests = fillBuckets(
      [...classes.values()].reduce<SeriesPoint[]>((acc, pts) => addSeries(acc, pts), []),
      input.startMs,
      input.endMs,
      input.bucketMs,
    );
    const errors = fillBuckets(classes.get("5xx") ?? [], input.startMs, input.endMs, input.bucketMs);
    const p95Ms = p95.get(service) ?? null;
    const evaluation = evaluateEndpoint({ service, total, server5xx, p95Ms });
    rows.push({
      service,
      background: isBackgroundService(service),
      total,
      ok2xx,
      client4xx,
      server5xx,
      errorRate: total ? server5xx / total : 0,
      clientErrorRate: total ? client4xx / total : 0,
      p50Ms: p50.get(service) ?? null,
      p95Ms,
      status: evaluation.status,
      reasons: evaluation.reasons,
      requests,
      errors,
    });
  }
  const rank: Record<EndpointHealth["status"], number> = { crit: 0, warn: 1, ok: 2, unknown: 3 };
  return rows.sort((a, b) => rank[a.status] - rank[b.status] || b.errorRate - a.errorRate || b.total - a.total);
}

export async function fetchEndpointInputs(
  token: string,
  projectId: string,
  range: { startMs: number; endMs: number; bucketSeconds: number },
): Promise<EndpointRawInputs> {
  const windowSeconds = Math.max(60, Math.round((range.endMs - range.startMs) / 1000));
  const [counts, p50, p95] = await Promise.all([
    listTimeSeries(token, projectId, {
      filter: `metric.type="run.googleapis.com/request_count" AND ${RUN_REVISION}`,
      startMs: range.startMs,
      endMs: range.endMs,
      alignmentSeconds: range.bucketSeconds,
      aligner: "ALIGN_SUM",
      reducer: "REDUCE_SUM",
      groupBy: ["resource.labels.service_name", "metric.labels.response_code_class"],
    }),
    listTimeSeries(token, projectId, {
      filter: `metric.type="run.googleapis.com/request_latencies" AND ${RUN_REVISION}`,
      startMs: range.startMs,
      endMs: range.endMs,
      alignmentSeconds: windowSeconds,
      aligner: "ALIGN_PERCENTILE_50",
      reducer: "REDUCE_MAX",
      groupBy: ["resource.labels.service_name"],
    }),
    listTimeSeries(token, projectId, {
      filter: `metric.type="run.googleapis.com/request_latencies" AND ${RUN_REVISION}`,
      startMs: range.startMs,
      endMs: range.endMs,
      alignmentSeconds: windowSeconds,
      aligner: "ALIGN_PERCENTILE_95",
      reducer: "REDUCE_MAX",
      groupBy: ["resource.labels.service_name"],
    }),
  ]);
  return { counts, p50, p95, startMs: range.startMs, endMs: range.endMs, bucketMs: range.bucketSeconds * 1000 };
}
