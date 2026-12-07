// Admin health dashboard (#566) — Cloud Monitoring reader.
//
// One thin wrapper over `timeSeries.list` plus PURE helpers that turn the
// API's shape into ours. The parsing is exported so the tests can feed it a
// recorded response instead of Google.

import type { SeriesPoint } from "./types";

export interface MonitoringSeries {
  labels: Record<string, string>;
  /** Ascending by time (the API returns descending). */
  points: SeriesPoint[];
}

interface RawTimeSeries {
  metric?: { labels?: Record<string, string> };
  resource?: { labels?: Record<string, string> };
  valueType?: string;
  points?: Array<{
    interval?: { startTime?: string; endTime?: string };
    value?: { int64Value?: string; doubleValue?: number };
  }>;
}

export interface TimeSeriesQuery {
  filter: string;
  startMs: number;
  endMs: number;
  alignmentSeconds: number;
  aligner: "ALIGN_SUM" | "ALIGN_PERCENTILE_50" | "ALIGN_PERCENTILE_95" | "ALIGN_RATE";
  reducer: "REDUCE_SUM" | "REDUCE_MAX" | "REDUCE_MEAN";
  groupBy: string[];
}

export function parseTimeSeries(body: { timeSeries?: RawTimeSeries[] }): MonitoringSeries[] {
  return (body.timeSeries ?? []).map((ts) => ({
    labels: { ...(ts.resource?.labels ?? {}), ...(ts.metric?.labels ?? {}) },
    points: (ts.points ?? [])
      .map((p) => ({
        t: Date.parse(p.interval?.startTime ?? p.interval?.endTime ?? ""),
        v: p.value?.int64Value != null ? Number(p.value.int64Value) : Number(p.value?.doubleValue ?? 0),
      }))
      .filter((p) => Number.isFinite(p.t))
      .sort((a, b) => a.t - b.t),
  }));
}

export function buildTimeSeriesUrl(projectId: string, q: TimeSeriesQuery): string {
  const params = new URLSearchParams({
    filter: q.filter,
    "interval.startTime": new Date(q.startMs).toISOString(),
    "interval.endTime": new Date(q.endMs).toISOString(),
    "aggregation.alignmentPeriod": `${q.alignmentSeconds}s`,
    "aggregation.perSeriesAligner": q.aligner,
    "aggregation.crossSeriesReducer": q.reducer,
  });
  for (const f of q.groupBy) params.append("aggregation.groupByFields", f);
  return `https://monitoring.googleapis.com/v3/projects/${projectId}/timeSeries?${params.toString()}`;
}

export async function listTimeSeries(
  token: string,
  projectId: string,
  q: TimeSeriesQuery,
): Promise<MonitoringSeries[]> {
  const out: MonitoringSeries[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const url = buildTimeSeriesUrl(projectId, q) + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const body = (await res.json()) as { timeSeries?: RawTimeSeries[]; nextPageToken?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`monitoring ${res.status}: ${body.error?.message ?? "request failed"}`);
    out.push(...parseTimeSeries(body));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

/** Sum of all points in a series. */
export function sum(points: SeriesPoint[]): number {
  return points.reduce((acc, p) => acc + p.v, 0);
}

/** Fill a bucketed series so every bucket in [startMs, endMs) exists (zeros for gaps). */
export function fillBuckets(points: SeriesPoint[], startMs: number, endMs: number, bucketMs: number): SeriesPoint[] {
  const byBucket = new Map<number, number>();
  for (const p of points) {
    const b = startMs + Math.floor((p.t - startMs) / bucketMs) * bucketMs;
    byBucket.set(b, (byBucket.get(b) ?? 0) + p.v);
  }
  const out: SeriesPoint[] = [];
  for (let t = startMs; t < endMs; t += bucketMs) out.push({ t, v: byBucket.get(t) ?? 0 });
  return out;
}

/** Add two bucketed series point-wise (same bucket grid). */
export function addSeries(a: SeriesPoint[], b: SeriesPoint[]): SeriesPoint[] {
  const byT = new Map<number, number>();
  for (const p of a) byT.set(p.t, (byT.get(p.t) ?? 0) + p.v);
  for (const p of b) byT.set(p.t, (byT.get(p.t) ?? 0) + p.v);
  return [...byT.entries()].sort((x, y) => x[0] - y[0]).map(([t, v]) => ({ t, v }));
}
