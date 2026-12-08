import "server-only";

// Admin health dashboard (#566) — composition. Every reader runs behind
// `Promise.allSettled`: a 403 from Logging or a Monitoring quota blip turns
// into a `degraded` row on the page, never into a 500. Cached 60 s per window
// (data cache) — the APIs are metered and an operator refreshing the tab is
// the common case.

import { unstable_cache } from "next/cache";

import { buildEndpointHealth, fetchEndpointInputs } from "./endpoints";
import { buildProductFlows, fetchProductFlowCounts, type ProductFlowCounts } from "./flows";
import { gcFitnessProjectId, googleAccessToken } from "./google-access-token";
import {
  buildFirestoreCounts,
  buildIdentityCounts,
  fetchFirestoreSeries,
  fetchIdentitySeries,
  type IdentityCounts,
  type Platform,
} from "./identity";
import { fetchInviteCounts, type InviteCounts } from "./invites";
import { fetchErrorLogs, type ErrorLogSummary } from "./logging";
import type { MonitoringSeries } from "./monitoring";
import {
  evaluateAppleWeb,
  evaluateFirestoreDenied,
  evaluateGuestConversion,
  evaluateInvites,
  evaluateSignIn,
} from "./thresholds";
import { WINDOW_SPEC, type EndpointHealth, type FlowHealth, type HealthDashboardData, type HealthWindow } from "./types";

/** PURE: the flow tiles from the readers' numbers. Exported for the tests. */
export function buildFlows(input: {
  endpoints: EndpointHealth[];
  previousEndpointTotals: Map<string, number> | null;
  identity: IdentityCounts | null;
  firestore: ReturnType<typeof buildFirestoreCounts> | null;
  invites: InviteCounts | null;
  errorLogs: ErrorLogSummary | null;
}): FlowHealth[] {
  const flows: FlowHealth[] = [];

  if (input.invites) {
    const { sent, skipped, failed } = input.invites;
    const ev = evaluateInvites(input.invites);
    flows.push({
      key: "invites",
      values: { sent, skipped, failed },
      value: sent + skipped + failed === 0 ? { kind: "none" } : { kind: "count", n: sent },
      status: ev.status,
      reasons: ev.reasons,
      source: "inviteMarkers",
    });
  }

  if (input.identity) {
    for (const platform of ["ios", "android", "web"] as Platform[]) {
      const { ok, failed } = input.identity.signIn[platform];
      const ev = evaluateSignIn({ ok, failed });
      flows.push({
        key: `signin-${platform}`,
        values: { ok, failed },
        value: ok + failed === 0 ? { kind: "none" } : { kind: "pct", rate: ok / (ok + failed) },
        status: ev.status,
        reasons: ev.reasons,
        source: "identityToolkit",
      });
    }
    const starts = input.identity.webFlowStarts.android;
    const completions = input.identity.signIn.android.ok;
    const ev = evaluateAppleWeb({ starts, completions });
    flows.push({
      key: "web-flow-android",
      values: { starts, completions },
      value: starts === 0 ? { kind: "none" } : { kind: "ratio", a: completions, b: starts },
      status: ev.status,
      reasons: ev.reasons,
      source: "identityToolkit",
    });
  }

  const byService = new Map(input.endpoints.map((e) => [e.service, e]));
  const provisioned = byService.get("provisionguest")?.ok2xx ?? 0;
  const upgraded = byService.get("upgradeguestaccount")?.ok2xx ?? 0;
  const previousUpgraded = input.previousEndpointTotals?.get("upgradeguestaccount") ?? 0;
  if (byService.has("provisionguest") || byService.has("upgradeguestaccount") || input.previousEndpointTotals) {
    const ev = evaluateGuestConversion({ provisioned, upgraded, previousUpgraded });
    flows.push({
      key: "guest-conversion",
      values: { provisioned, upgraded, previousUpgraded },
      value: provisioned + upgraded === 0 ? { kind: "none" } : { kind: "ratio", a: upgraded, b: provisioned },
      status: ev.status,
      reasons: ev.reasons,
      spark: byService.get("upgradeguestaccount")?.requests,
      source: "cloudRun",
    });
  }

  if (input.firestore) {
    const ev = evaluateFirestoreDenied(input.firestore);
    flows.push({
      key: "firestore-denied",
      values: { denied: input.firestore.denied, total: input.firestore.total },
      value: input.firestore.total === 0 ? { kind: "none" } : { kind: "pct", rate: input.firestore.denied / input.firestore.total },
      status: ev.status,
      reasons: ev.reasons,
      source: "firestoreApi",
    });
  }

  if (input.errorLogs) {
    const total = Object.values(input.errorLogs.byService).reduce((a, b) => a + b, 0);
    const top = Object.entries(input.errorLogs.byService)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([s, n]) => `${s} ${n}`)
      .join(" · ");
    flows.push({
      key: "error-logs",
      values: { top, total },
      value: { kind: "count", n: total },
      status: total === 0 ? "ok" : total >= 20 ? "crit" : "warn",
      // Log lines are operator-facing raw text; the key renders them verbatim.
      reasons: total ? input.errorLogs.sample.slice(0, 3).map((s) => ({ key: "logSample", values: undefined, text: `${s.service}: ${s.text.slice(0, 140)}` })) : [],
      source: "cloudLogging",
    });
  }

  return flows;
}

async function loadUncached(window: HealthWindow): Promise<HealthDashboardData> {
  const spec = WINDOW_SPEC[window];
  const endMs = Math.floor(Date.now() / 60_000) * 60_000;
  const startMs = endMs - spec.seconds * 1000;
  const previous = { startMs: startMs - spec.seconds * 1000, endMs: startMs };
  const degraded: HealthDashboardData["degraded"] = [];

  const projectId = gcFitnessProjectId();
  const token = await googleAccessToken();

  const settled = await Promise.allSettled([
    fetchEndpointInputs(token, projectId, { startMs, endMs, bucketSeconds: spec.bucketSeconds }),
    fetchEndpointInputs(token, projectId, { ...previous, bucketSeconds: spec.seconds }),
    fetchIdentitySeries(token, projectId, { startMs, endMs }),
    fetchFirestoreSeries(token, projectId, { startMs, endMs }),
    fetchInviteCounts({ startMs, endMs }),
    fetchErrorLogs(token, projectId, { startMs, endMs }),
    fetchProductFlowCounts({ startMs, endMs }),
  ]);
  const pick = <T,>(i: number, source: string): T | null => {
    const r = settled[i];
    if (r.status === "fulfilled") return r.value as T;
    degraded.push({ source, message: r.reason instanceof Error ? r.reason.message : String(r.reason) });
    return null;
  };

  const endpointInputs = pick<Awaited<ReturnType<typeof fetchEndpointInputs>>>(0, "Cloud Run (Monitoring)");
  const previousInputs = pick<Awaited<ReturnType<typeof fetchEndpointInputs>>>(1, "Cloud Run, ventana anterior");
  const identitySeries = pick<MonitoringSeries[]>(2, "Identity Toolkit (Monitoring)");
  const firestoreSeries = pick<MonitoringSeries[]>(3, "Firestore (Monitoring)");
  const invites = pick<InviteCounts>(4, "Invitaciones (Firestore)");
  const errorLogs = pick<ErrorLogSummary>(5, "Cloud Logging");
  const productCounts = pick<ProductFlowCounts>(6, "Flujos de producto (Firestore)");

  const endpoints = endpointInputs ? buildEndpointHealth(endpointInputs) : [];
  const previousTotals = previousInputs
    ? new Map(buildEndpointHealth(previousInputs).map((e) => [e.service, e.ok2xx]))
    : null;

  const flows = buildFlows({
    endpoints,
    previousEndpointTotals: previousTotals,
    identity: identitySeries ? buildIdentityCounts(identitySeries) : null,
    firestore: firestoreSeries ? buildFirestoreCounts(firestoreSeries) : null,
    invites,
    errorLogs,
  });

  const productFlows = productCounts ? buildProductFlows(productCounts) : [];

  return { window, generatedAt: Date.now(), rangeStart: startMs, rangeEnd: endMs, endpoints, flows, productFlows, degraded };
}

export async function loadHealthDashboard(window: HealthWindow): Promise<HealthDashboardData> {
  // v2: `productFlows` joined the shape (#566); a v1 entry cached for 60 s would lack it.
  const cached = unstable_cache((w: HealthWindow) => loadUncached(w), ["gc-fitness-health-dashboard-v2"], {
    revalidate: 60,
  });
  return cached(window);
}
