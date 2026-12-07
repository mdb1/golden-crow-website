// Admin health dashboard (#566) — Identity Toolkit + Firestore, read from the
// `serviceruntime.googleapis.com/api/request_count` metric Google keeps for
// every consumed API. The `credential_id` label is the API-key id, which is how
// a sign-in is attributed to a platform: iOS, Android and the web each have
// their own key in Firebase.

import { listTimeSeries, sum, type MonitoringSeries } from "./monitoring";

export type Platform = "ios" | "android" | "web" | "other";

/** API-key ids (NOT the key strings) of the three Firebase apps, by prefix. */
export const API_KEY_PLATFORMS: ReadonlyArray<{ prefix: string; platform: Platform }> = [
  { prefix: "apikey:4c382f32", platform: "android" },
  { prefix: "apikey:9df311f7", platform: "ios" },
  { prefix: "apikey:92cd3ea3", platform: "web" },
];

export function platformOf(credentialId: string | undefined): Platform {
  if (!credentialId) return "other";
  return API_KEY_PLATFORMS.find((k) => credentialId.startsWith(k.prefix))?.platform ?? "other";
}

export interface IdentityCounts {
  /** SignInWithIdp per platform: 200 vs everything else. */
  signIn: Record<Platform, { ok: number; failed: number }>;
  /** Anonymous SignUp (guest provisioning) per platform. */
  signUp: Record<Platform, { ok: number; failed: number }>;
  /** CreateAuthUri = a web OAuth flow started (Apple on Android, Google web fallback). */
  webFlowStarts: Record<Platform, number>;
}

function emptyPlatforms<T>(make: () => T): Record<Platform, T> {
  return { ios: make(), android: make(), web: make(), other: make() };
}

/** PURE: fold the consumed_api series (method × credential × response_code). */
export function buildIdentityCounts(series: MonitoringSeries[]): IdentityCounts {
  const out: IdentityCounts = {
    signIn: emptyPlatforms(() => ({ ok: 0, failed: 0 })),
    signUp: emptyPlatforms(() => ({ ok: 0, failed: 0 })),
    webFlowStarts: emptyPlatforms(() => 0),
  };
  for (const s of series) {
    const method = (s.labels.method ?? "").split(".").pop() ?? "";
    const platform = platformOf(s.labels.credential_id);
    const code = s.labels.response_code ?? "";
    const n = sum(s.points);
    const bucket = code === "200" ? "ok" : "failed";
    if (method === "SignInWithIdp") out.signIn[platform][bucket] += n;
    else if (method === "SignUp") out.signUp[platform][bucket] += n;
    else if (method === "CreateAuthUri" && code === "200") out.webFlowStarts[platform] += n;
  }
  return out;
}

export interface FirestoreCounts {
  total: number;
  denied: number;
  byCode: Record<string, number>;
}

/** PURE: 403 is PERMISSION_DENIED — a rule rejecting a real client payload. */
export function buildFirestoreCounts(series: MonitoringSeries[]): FirestoreCounts {
  const byCode: Record<string, number> = {};
  for (const s of series) {
    const code = s.labels.response_code ?? "?";
    byCode[code] = (byCode[code] ?? 0) + sum(s.points);
  }
  const total = Object.values(byCode).reduce((a, b) => a + b, 0);
  return { total, denied: byCode["403"] ?? 0, byCode };
}

function consumedApiFilter(service: string): string {
  return `metric.type="serviceruntime.googleapis.com/api/request_count" AND resource.type="consumed_api" AND resource.labels.service="${service}"`;
}

export async function fetchIdentitySeries(
  token: string,
  projectId: string,
  range: { startMs: number; endMs: number },
): Promise<MonitoringSeries[]> {
  return listTimeSeries(token, projectId, {
    filter: consumedApiFilter("identitytoolkit.googleapis.com"),
    startMs: range.startMs,
    endMs: range.endMs,
    alignmentSeconds: Math.max(60, Math.round((range.endMs - range.startMs) / 1000)),
    aligner: "ALIGN_SUM",
    reducer: "REDUCE_SUM",
    groupBy: ["resource.labels.method", "resource.labels.credential_id", "metric.labels.response_code"],
  });
}

export async function fetchFirestoreSeries(
  token: string,
  projectId: string,
  range: { startMs: number; endMs: number },
): Promise<MonitoringSeries[]> {
  return listTimeSeries(token, projectId, {
    filter: consumedApiFilter("firestore.googleapis.com"),
    startMs: range.startMs,
    endMs: range.endMs,
    alignmentSeconds: Math.max(60, Math.round((range.endMs - range.startMs) / 1000)),
    aligner: "ALIGN_SUM",
    reducer: "REDUCE_SUM",
    groupBy: ["metric.labels.response_code"],
  });
}
