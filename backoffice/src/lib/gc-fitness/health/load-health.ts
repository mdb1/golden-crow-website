import "server-only";

// Admin health dashboard (#566) — composition. Every reader runs behind
// `Promise.allSettled`: a 403 from Logging or a Monitoring quota blip turns
// into a `degraded` row on the page, never into a 500. Cached 60 s per window
// (data cache) — the APIs are metered and an operator refreshing the tab is
// the common case.

import { unstable_cache } from "next/cache";

import {
  CLIENT_PLATFORMS,
  fetchClientEventCounts,
  formatTopCodes,
  formatWatchTopCodes,
  INFORMATIONAL_CLIENT_EVENTS,
  type ClientEventCounts,
} from "./client-events";
import { buildEndpointHealth, fetchEndpointInputs } from "./endpoints";
import { fetchFlowLogs, type FlowLogTally } from "./flow-logs";
import { buildProductFlows, deltaOf, fetchProductFlowCounts, SCAN_CAP, type ProductFlowCounts } from "./flows";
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
  evaluateClientErrors,
  evaluateFirestoreDenied,
  evaluateFunctionFlow,
  evaluateGuestConversion,
  evaluateInvites,
  evaluateSignIn,
  evaluateWatch,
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
  /** Failures the apps reported (`client_events`, gc-fitness#1765), this window and the previous one. */
  clientEvents: ClientEventCounts | null;
  /** Cloud Functions flow log per flow × outcome (gc-fitness#1765). */
  flowLogs: FlowLogTally | null;
  /** "Now" for the «hace 2 h» of the watch tiles; the loader passes its generation time. */
  now?: number;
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

  if (input.clientEvents) {
    const { current, previous } = input.clientEvents;
    const ev = evaluateClientErrors({ total: current.total });
    // The triples are operator-facing identifiers (`ios signin.google/no-id-token ×12`): the
    // `logSample` key renders them verbatim, like the error-log lines.
    const reasons = [
      ...ev.reasons,
      ...current.topCodes.map((t) => ({ key: "logSample", values: undefined, text: `${t.platform} ${t.flow}/${t.code} ×${t.n}` })),
    ];
    // Non-failures (`watch.finish` committed / resolved / deferred, gc-fitness#1875): named in
    // words, never in the count.
    for (const flow of Object.keys(current.informational).sort()) {
      reasons.push({ key: INFORMATIONAL_CLIENT_EVENTS[flow].reason, values: { count: current.informational[flow] } });
    }
    if (current.capped) reasons.push({ key: "scanCapped", values: { count: SCAN_CAP } });
    flows.push({
      key: "client-errors",
      values: {
        total: current.total,
        ios: current.byPlatform.ios,
        android: current.byPlatform.android,
        previous: previous.total,
        top: formatTopCodes(current) || "—",
      },
      value: { kind: "count", n: current.total },
      status: ev.status,
      reasons,
      source: "firestore",
      delta: deltaOf({ current: current.total, previous: previous.total }),
    });

    // «Relojes» (gc-fitness#1877): the watch flows per platform — ios = Apple Watch,
    // android = Wear OS — from the same rows. Same failures as above, seen per person.
    const now = input.now ?? Date.now();
    for (const platform of CLIENT_PLATFORMS) {
      const w = current.watch[platform];
      const ev = evaluateWatch(w);
      const reasons = [
        ...ev.reasons,
        ...w.topCodes.map((c) => ({ key: "logSample", values: undefined, text: `${c.flow}/${c.code} ×${c.n}` })),
      ];
      if (w.lastFailureAt != null) reasons.push({ key: "watchLastFailure", values: { agoMs: Math.max(0, now - w.lastFailureAt) } });
      if (w.informational > 0) reasons.push({ key: "watchInformational", values: { count: w.informational } });
      if (current.capped) reasons.push({ key: "scanCapped", values: { count: SCAN_CAP } });
      flows.push({
        key: `watch-${platform}`,
        values: {
          failures: w.failures,
          users: w.users,
          ok: w.informational,
          previous: previous.watch[platform].failures,
          top: formatWatchTopCodes(w) || "—",
        },
        value: w.failures + w.informational === 0 ? { kind: "none" } : { kind: "count", n: w.failures },
        status: ev.status,
        reasons,
        source: "firestore",
      });
    }
  }

  if (input.flowLogs) {
    // One tile per flow seen in the window, alphabetical so the grid is stable between loads.
    for (const flow of Object.keys(input.flowLogs).sort()) {
      const c = input.flowLogs[flow];
      const ev = evaluateFunctionFlow(c);
      const attempts = c.ok + c.skipped + c.failed;
      const worstStep = Object.entries(c.failedSteps).sort((a, b) => b[1] - a[1])[0];
      if (worstStep) ev.reasons.push({ key: "logSample", values: undefined, text: `${flow}.${worstStep[0]} failed ×${worstStep[1]}` });
      flows.push({
        key: "fn-flow",
        values: { flow, ok: c.ok, skipped: c.skipped, failed: c.failed, rejected: c.rejected },
        value: attempts === 0 ? { kind: "none" } : { kind: "pct", rate: c.ok / attempts },
        status: ev.status,
        reasons: ev.reasons,
        source: "cloudLogging",
      });
    }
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
    fetchClientEventCounts({ startMs, endMs }),
    fetchFlowLogs(token, projectId, { startMs, endMs }),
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
  const clientEvents = pick<ClientEventCounts>(7, "Fallos reportados por las apps (Firestore client_events)");
  const flowLogs = pick<FlowLogTally>(8, "Flujos de functions (Cloud Logging)");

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
    clientEvents,
    flowLogs,
    now: Date.now(),
  });

  const productFlows = productCounts ? buildProductFlows(productCounts) : [];

  return { window, generatedAt: Date.now(), rangeStart: startMs, rangeEnd: endMs, endpoints, flows, productFlows, degraded };
}

export async function loadHealthDashboard(window: HealthWindow): Promise<HealthDashboardData> {
  // v2: `productFlows` joined the shape (#566); v3: the client-errors + fn-flow tiles
  // (gc-fitness#1765); v4: the «Relojes» tiles (gc-fitness#1877). An entry cached for 60 s
  // under the old key would lack them.
  const cached = unstable_cache((w: HealthWindow) => loadUncached(w), ["gc-fitness-health-dashboard-v4"], {
    revalidate: 60,
  });
  return cached(window);
}
