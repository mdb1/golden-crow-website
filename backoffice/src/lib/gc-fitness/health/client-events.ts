import "server-only";

// Admin health dashboard (#566) — failures the apps report THEMSELVES (gc-fitness#1765).
//
// Everything else on the board is server-side: a sign-in that dies before it reaches
// Firebase (the Android Credential Manager outage, gc-fitness#1760), a provisioning
// callable that never answers, a workout finalize that throws on-device — none of them
// leaves a trace in Monitoring or Logging. From 2.4.x the apps write one doc per such
// failure to `client_events`:
//
//   { uid, platform: "ios"|"android", flow: "signin.google"|"signin.apple"|"signin.guest"|
//     "provisioning"|"workout.finalize"|"watch.finish", code: string ≤ 80, appVersion, build?,
//     occurredAt: Timestamp (device clock), at: Timestamp (server) }   TTL 30 d
//
// One flow breaks the "one doc per failure" rule ON PURPOSE: `watch.finish` (gc-fitness#1875)
// reports EVERY terminal branch of the iPhone's headless commit of a wrist-finished workout,
// successes included. Its non-failure codes are listed in `INFORMATIONAL_CLIENT_EVENTS`: they
// stay out of the failure count and the top triples, and the tile names them apart.
//
// The reader is a single-field range on `at` (the SERVER time — a device with a wrong
// clock still lands in the right window) with a `select` projection capped at
// `SCAN_CAP`, this window and the previous one. Never a full scan.

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { FirestoreCollections } from "../collections";
import { previousRange, SCAN_CAP, type Range } from "./flows";

export type ClientPlatform = "ios" | "android";

export interface ClientEventRow {
  platform?: unknown;
  flow?: unknown;
  code?: unknown;
}

/**
 * Codes that are NOT failures, per flow (gc-fitness `.planning/schemas/client-events.md`).
 * `reason` is the `admin.health.reasons.*` key that names the flow in words on the tile
 * («Finish del reloj» / "Watch finish"). Any other code of the flow — `auth_missing`,
 * `unparseable_log_id`, `assignment_not_found`, `client_mismatch`, `self_assignment_failed:*`,
 * `commit_failed:*`, or one we do not know yet — counts as a failure: an unknown code must
 * not hide.
 */
export const INFORMATIONAL_CLIENT_EVENTS: Record<string, { codes: ReadonlySet<string>; reason: string }> = {
  "watch.finish": {
    codes: new Set(["committed", "self_assignment_resolved", "deferred_to_live_vm"]),
    reason: "clientWatchFinishInfo",
  },
};

export function isInformationalClientEvent(flow: string, code: string): boolean {
  return Object.hasOwn(INFORMATIONAL_CLIENT_EVENTS, flow) && INFORMATIONAL_CLIENT_EVENTS[flow].codes.has(code);
}

export interface ClientEventTally {
  /** FAILURES only: informational docs (see `INFORMATIONAL_CLIENT_EVENTS`) are in `informational`. */
  total: number;
  byPlatform: Record<ClientPlatform, number>;
  byFlow: Record<string, number>;
  /** The three most frequent `platform × flow × code` triples, most frequent first. */
  topCodes: Array<{ platform: string; flow: string; code: string; n: number }>;
  /** Non-failure docs per flow (`watch.finish` → committed, …); never in `total`. */
  informational: Record<string, number>;
  /** The projection hit `SCAN_CAP`: `total` is a floor, not the count. */
  capped: boolean;
}

export interface ClientEventCounts {
  current: ClientEventTally;
  previous: ClientEventTally;
}

/** How many top triples the tile names. */
export const TOP_CODES = 3;

const str = (v: unknown, fallback: string) => (typeof v === "string" && v.length > 0 ? v : fallback);

/**
 * PURE: the tally from the projected rows. Unknown platforms count in `total` only;
 * informational codes count in `informational` only. `capped` looks at the raw rows.
 */
export function tallyClientEvents(rows: ClientEventRow[]): ClientEventTally {
  const byPlatform: Record<ClientPlatform, number> = { ios: 0, android: 0 };
  const byFlow: Record<string, number> = {};
  const informational: Record<string, number> = {};
  const triples = new Map<string, { platform: string; flow: string; code: string; n: number }>();
  let total = 0;
  for (const r of rows) {
    const platform = str(r.platform, "?");
    const flow = str(r.flow, "?");
    const code = str(r.code, "?");
    if (isInformationalClientEvent(flow, code)) {
      informational[flow] = (informational[flow] ?? 0) + 1;
      continue;
    }
    total += 1;
    if (platform === "ios" || platform === "android") byPlatform[platform] += 1;
    byFlow[flow] = (byFlow[flow] ?? 0) + 1;
    const k = `${platform}\u0000${flow}\u0000${code}`;
    const t = triples.get(k);
    if (t) t.n += 1;
    else triples.set(k, { platform, flow, code, n: 1 });
  }
  const topCodes = [...triples.values()]
    .sort((a, b) => b.n - a.n || a.platform.localeCompare(b.platform) || a.flow.localeCompare(b.flow) || a.code.localeCompare(b.code))
    .slice(0, TOP_CODES);
  return { total, byPlatform, byFlow, topCodes, informational, capped: rows.length >= SCAN_CAP };
}

/** "ios signin.google/no-id-token ×12 · android provisioning/timeout ×3" — the tile's detail. */
export function formatTopCodes(tally: ClientEventTally): string {
  return tally.topCodes.map((t) => `${t.platform} ${t.flow}/${t.code} ×${t.n}`).join(" · ");
}

async function readWindow(range: Range): Promise<ClientEventTally> {
  const snap = await gcFitnessFirestore()
    .collection(FirestoreCollections.clientEvents)
    .where("at", ">=", new Date(range.startMs))
    .where("at", "<", new Date(range.endMs))
    .select("platform", "flow", "code")
    .limit(SCAN_CAP)
    .get();
  return tallyClientEvents(snap.docs.map((d) => ({ platform: d.get("platform"), flow: d.get("flow"), code: d.get("code") })));
}

export async function fetchClientEventCounts(range: Range): Promise<ClientEventCounts> {
  const [current, previous] = await Promise.all([readWindow(range), readWindow(previousRange(range))]);
  return { current, previous };
}
