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
//     "provisioning"|"workout.finalize"|"watch.finish"|"watch.session", code: string ≤ 80, appVersion, build?,
//     occurredAt: Timestamp (device clock), at: Timestamp (server) }   TTL 30 d
//
// One flow breaks the "one doc per failure" rule ON PURPOSE: `watch.finish` (gc-fitness#1875)
// reports EVERY terminal branch of the iPhone's headless commit of a wrist-finished workout,
// successes included. Its non-failure codes are listed in `INFORMATIONAL_CLIENT_EVENTS`: they
// stay out of the failure count and the top triples, and the tile names them apart.
//
// The watch flows (`watch.finish`, `watch.session` — gc-fitness#1877) also get a tile of their
// own PER PLATFORM («Relojes»: ios = Apple Watch, android = Wear OS) from the SAME rows:
// `tallyWatchEvents` splits failures / informational, counts distinct users and names the
// last failure. That is why the projection carries `uid` and `at` too — no extra read.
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
  /** Only the watch tile reads these two (distinct users, last failure). */
  uid?: unknown;
  /** Server time: a Firestore `Timestamp` in production, a `Date` or epoch ms in tests. */
  at?: unknown;
}

/** The flows the «Relojes» tile looks at (gc-fitness#1875, #1877). */
export const WATCH_FLOWS: ReadonlySet<string> = new Set(["watch.finish", "watch.session"]);

export const CLIENT_PLATFORMS: readonly ClientPlatform[] = ["ios", "android"];

export interface WatchPlatformTally {
  /** Non-informational docs of `WATCH_FLOWS` (`paired_not_installed`, `commit_failed:*`, …). */
  failures: number;
  /** `watch.finish` committed / resolved / deferred: proof the path works, never a failure. */
  informational: number;
  /** Distinct `uid` among the failures; docs without a uid share one "?" bucket. */
  users: number;
  /** The three most frequent `flow × code` pairs among the failures, most frequent first. */
  topCodes: Array<{ flow: string; code: string; n: number }>;
  /** Server time (`at`) of the newest failure, epoch ms; `null` with no failure or no readable `at`. */
  lastFailureAt: number | null;
}

/** ios = Apple Watch, android = Wear OS. Rows of an unknown platform are left out. */
export type WatchTally = Record<ClientPlatform, WatchPlatformTally>;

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
  /** The «Relojes» tile's numbers (gc-fitness#1877): the watch flows, per platform. */
  watch: WatchTally;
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

/** Epoch ms from a Firestore `Timestamp`, a `Date` or a number; `null` otherwise. */
export function millisOf(v: unknown): number | null {
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v && typeof v === "object" && typeof (v as { toMillis?: unknown }).toMillis === "function") {
    const ms = (v as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/**
 * PURE: the «Relojes» numbers (gc-fitness#1877) — the `watch.finish` + `watch.session` rows
 * per platform, failures apart from the informational codes. Other flows and unknown
 * platforms are ignored here (they still count on the «Fallos reportados» tile).
 */
export function tallyWatchEvents(rows: ClientEventRow[]): WatchTally {
  const acc = Object.fromEntries(
    CLIENT_PLATFORMS.map((p) => [p, { failures: 0, informational: 0, uids: new Set<string>(), pairs: new Map<string, { flow: string; code: string; n: number }>(), last: null as number | null }]),
  ) as Record<ClientPlatform, { failures: number; informational: number; uids: Set<string>; pairs: Map<string, { flow: string; code: string; n: number }>; last: number | null }>;
  for (const r of rows) {
    const platform = str(r.platform, "?");
    const flow = str(r.flow, "?");
    if (!WATCH_FLOWS.has(flow) || (platform !== "ios" && platform !== "android")) continue;
    const code = str(r.code, "?");
    const a = acc[platform];
    if (isInformationalClientEvent(flow, code)) {
      a.informational += 1;
      continue;
    }
    a.failures += 1;
    a.uids.add(str(r.uid, "?"));
    const k = `${flow}\u0000${code}`;
    const pair = a.pairs.get(k);
    if (pair) pair.n += 1;
    else a.pairs.set(k, { flow, code, n: 1 });
    const t = millisOf(r.at);
    if (t != null && (a.last == null || t > a.last)) a.last = t;
  }
  const out = {} as WatchTally;
  for (const p of CLIENT_PLATFORMS) {
    const a = acc[p];
    out[p] = {
      failures: a.failures,
      informational: a.informational,
      users: a.uids.size,
      topCodes: [...a.pairs.values()]
        .sort((x, y) => y.n - x.n || x.flow.localeCompare(y.flow) || x.code.localeCompare(y.code))
        .slice(0, TOP_CODES),
      lastFailureAt: a.last,
    };
  }
  return out;
}

/** "watch.session/paired_not_installed ×4 · watch.finish/auth_missing ×1" — the watch tile's detail. */
export function formatWatchTopCodes(t: WatchPlatformTally): string {
  return t.topCodes.map((c) => `${c.flow}/${c.code} ×${c.n}`).join(" · ");
}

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
  return { total, byPlatform, byFlow, topCodes, informational, watch: tallyWatchEvents(rows), capped: rows.length >= SCAN_CAP };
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
    .select("platform", "flow", "code", "uid", "at")
    .limit(SCAN_CAP)
    .get();
  return tallyClientEvents(
    snap.docs.map((d) => ({ platform: d.get("platform"), flow: d.get("flow"), code: d.get("code"), uid: d.get("uid"), at: d.get("at") })),
  );
}

export async function fetchClientEventCounts(range: Range): Promise<ClientEventCounts> {
  const [current, previous] = await Promise.all([readWindow(range), readWindow(previousRange(range))]);
  return { current, previous };
}
