import "server-only";

// Admin health dashboard (#566) — product flows, read from Firestore.
//
// What the users actually DID in the window (workouts, habits, nutrition, photos,
// body weight, chat) against the previous window of the same length. A flow that
// breaks silently — a write the rules now reject, a decoder that drops a field, a
// Cloud Function denorm that stopped — never produces a 5xx; it produces a drop,
// and that is what these tiles catch.
//
// Cost discipline: every number is a Firestore AGGREGATE COUNT over a single-field
// range on an indexed timestamp (single-field indexes always exist; no composite
// to deploy). Three exceptions read a projection (`select`) capped at `SCAN_CAP`
// docs, because "array non-empty", "status == active AND startedAt in range" and
// "quick_mode == true AND completedAt in range" are not expressible as a count with
// the indexes we have:
//   - the PR share + quick workouts: `prs` + `progressive_overload` + `quick_mode` of the
//     completed logs in the window (ONE read serves both tiles);
//   - quick workouts, previous window: `quick_mode` of the completed logs in the previous
//     window (the only tile whose baseline needs a projection — a `count()` would need the
//     composite `workout_logs(quick_mode, completedAt)`, which lives in gc-fitness and is
//     not deployed on purpose: ≤ SCAN_CAP reads per load, cached 60 s, is cheaper than an
//     index every write pays for);
//   - the abandon ratio: `status` of the logs started in the window shifted back 24 h.
// Never `getAll` / `batchGet` (fails silently on Vercel), never a full scan.
//
// Wire fields confirmed against gc-fitness (`.planning/schemas/*.md`, `firestore.rules`,
// the iOS Codable models), 2026-12-07:
//   workout_logs    `startedAt` / `completedAt` (camelCase on the wire — the schema doc's
//                   snake_case was a misdocumentation), `status` ∈ active|completed|abandoned,
//                   `prs: PRRecord[]?`, `progressive_overload: Bool?` (#576 PO mode),
//                   `quick_mode: Bool?` (gc-fitness#1777, written by iOS + Android from
//                   2.4.0 ONLY when the workout was shortened with quick mode (#818), never
//                   `false`; older logs lack the field and count as not-quick).
//   habit_logs      `loggedAt` (tap time; untap sets `deleted: true`, keeps the doc).
//   nutrition_logs  one doc per client-day, `updatedAt` co-written on every meal mark.
//   progress_photos `createdAt`.
//   users           `bodyWeightRecordedAt` — mirror of the latest `body_weight_logs` entry,
//                   written by iOS, Android and both Health syncs. The subcollection has no
//                   COLLECTION_GROUP index, so the mirror is what we can count: it counts
//                   USERS who logged a weight, not entries.
//   chats           `lastMessageAt` — CF-owned denorm (`onMessageCreated`). Counts CHATS with
//                   a message in the window, not messages: `collectionGroup("messages")`
//                   would also sweep `dm_threads/*/messages` and `ai_coach/*/messages`.
//                   A dead `onMessageCreated` shows up here as a drop — on purpose.

import type { Query } from "firebase-admin/firestore";

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { FirestoreCollections } from "../collections";
import { evaluateFlowDrop, evaluateProgressiveOverload, evaluateWorkoutAbandon } from "./thresholds";
import type { FlowHealth } from "./types";

/** Max docs read by each projection query (`select`). Past this the tile says so. */
export const SCAN_CAP = 2_000;

/** A workout that is still `active` this long after `startedAt` was abandoned. */
export const ABANDON_GRACE_MS = 24 * 3_600_000;

export interface Range {
  startMs: number;
  endMs: number;
}

export interface WindowCounts {
  current: number;
  previous: number;
}

export interface ProductFlowCounts {
  /** `completedAt` in range (only completed logs carry one). */
  workoutsCompleted: WindowCounts;
  /** `startedAt` in range, any status. */
  workoutsStarted: WindowCounts;
  /** Logs started in the window shifted back 24 h: how many are still `active`. */
  abandon: { starts: number; stillActive: number; capped: boolean };
  /** Completed logs in the window: how many carry a PR, how many ran in PO mode. */
  overload: { completed: number; withPr: number; poMode: number; capped: boolean };
  /**
   * Completed logs with `quick_mode == true`, this window vs. the previous one (both from
   * capped projections; `capped` when either window hit `SCAN_CAP`).
   */
  quickWorkouts: WindowCounts & { capped: boolean };
  habitLogs: WindowCounts;
  nutritionDays: WindowCounts;
  progressPhotos: WindowCounts;
  bodyWeightUsers: WindowCounts;
  activeChats: WindowCounts;
}

/** The previous window of the same length, ending where `range` starts. */
export function previousRange(range: Range): Range {
  const len = range.endMs - range.startMs;
  return { startMs: range.startMs - len, endMs: range.startMs };
}

/** Shift a range back by the abandon grace so every start inside it had 24 h to finish. */
export function abandonRange(range: Range): Range {
  return { startMs: range.startMs - ABANDON_GRACE_MS, endMs: range.endMs - ABANDON_GRACE_MS };
}

/** PURE: the PR share tally from the projected `prs` / `progressive_overload` fields. */
export function tallyOverload(rows: Array<{ prs?: unknown; progressive_overload?: unknown }>): {
  completed: number;
  withPr: number;
  poMode: number;
  capped: boolean;
} {
  let withPr = 0;
  let poMode = 0;
  for (const r of rows) {
    if (Array.isArray(r.prs) && r.prs.length > 0) withPr += 1;
    if (r.progressive_overload === true) poMode += 1;
  }
  return { completed: rows.length, withPr, poMode, capped: rows.length >= SCAN_CAP };
}

/** PURE: how many projected rows carry the literal `quick_mode: true` (gc-fitness#1777). */
export function tallyQuickMode(rows: Array<{ quick_mode?: unknown }>): { count: number; capped: boolean } {
  return { count: rows.filter((r) => r.quick_mode === true).length, capped: rows.length >= SCAN_CAP };
}

/** PURE: the abandon tally from the projected `status` field. */
export function tallyAbandon(statuses: unknown[]): { starts: number; stillActive: number; capped: boolean } {
  return {
    starts: statuses.length,
    stillActive: statuses.filter((s) => s === "active").length,
    capped: statuses.length >= SCAN_CAP,
  };
}

function inRange(query: Query, field: string, range: Range): Query {
  return query.where(field, ">=", new Date(range.startMs)).where(field, "<", new Date(range.endMs));
}

async function countIn(query: Query, field: string, range: Range): Promise<number> {
  const snap = await inRange(query, field, range).count().get();
  return snap.data().count;
}

async function countBoth(query: Query, field: string, range: Range): Promise<WindowCounts> {
  const [current, previous] = await Promise.all([countIn(query, field, range), countIn(query, field, previousRange(range))]);
  return { current, previous };
}

export async function fetchProductFlowCounts(range: Range): Promise<ProductFlowCounts> {
  const db = gcFitnessFirestore();
  const logs = db.collection(FirestoreCollections.workoutLogs);
  const [
    workoutsCompleted,
    workoutsStarted,
    abandonSnap,
    overloadSnap,
    previousQuickSnap,
    habitLogs,
    nutritionDays,
    progressPhotos,
    bodyWeightUsers,
    activeChats,
  ] = await Promise.all([
    countBoth(logs, "completedAt", range),
    countBoth(logs, "startedAt", range),
    inRange(logs, "startedAt", abandonRange(range)).select("status").limit(SCAN_CAP).get(),
    inRange(logs, "completedAt", range).select("prs", "progressive_overload", "quick_mode").limit(SCAN_CAP).get(),
    inRange(logs, "completedAt", previousRange(range)).select("quick_mode").limit(SCAN_CAP).get(),
    countBoth(db.collection(FirestoreCollections.habitLogs), "loggedAt", range),
    countBoth(db.collection(FirestoreCollections.nutritionLogs), "updatedAt", range),
    countBoth(db.collection(FirestoreCollections.progressPhotos), "createdAt", range),
    countBoth(db.collection(FirestoreCollections.users), "bodyWeightRecordedAt", range),
    countBoth(db.collection(FirestoreCollections.chats), "lastMessageAt", range),
  ]);
  const completedRows = overloadSnap.docs.map((d) => ({
    prs: d.get("prs"),
    progressive_overload: d.get("progressive_overload"),
    quick_mode: d.get("quick_mode"),
  }));
  const quickNow = tallyQuickMode(completedRows);
  const quickBefore = tallyQuickMode(previousQuickSnap.docs.map((d) => ({ quick_mode: d.get("quick_mode") })));
  return {
    workoutsCompleted,
    workoutsStarted,
    abandon: tallyAbandon(abandonSnap.docs.map((d) => d.get("status"))),
    overload: tallyOverload(completedRows),
    quickWorkouts: { current: quickNow.count, previous: quickBefore.count, capped: quickNow.capped || quickBefore.capped },
    habitLogs,
    nutritionDays,
    progressPhotos,
    bodyWeightUsers,
    activeChats,
  };
}

/** Change vs. the previous window as a ratio; `null` without a baseline. */
export function deltaOf(c: WindowCounts): number | null {
  return c.previous > 0 ? (c.current - c.previous) / c.previous : null;
}

function dropTile(key: string, counts: WindowCounts, extra: Record<string, number> = {}): FlowHealth {
  const ev = evaluateFlowDrop(counts);
  return {
    key,
    values: { current: counts.current, previous: counts.previous, ...extra },
    value: counts.current === 0 && counts.previous === 0 ? { kind: "none" } : { kind: "count", n: counts.current },
    status: ev.status,
    reasons: ev.reasons,
    source: "firestore",
    delta: deltaOf(counts),
  };
}

/** PURE: the product-flow tiles from the counts. Exported for the tests. */
export function buildProductFlows(c: ProductFlowCounts): FlowHealth[] {
  const flows: FlowHealth[] = [];

  flows.push(dropTile("workouts", c.workoutsCompleted, { started: c.workoutsStarted.current }));

  {
    const ev = evaluateWorkoutAbandon(c.abandon);
    if (c.abandon.capped) ev.reasons.push({ key: "scanCapped", values: { count: SCAN_CAP } });
    flows.push({
      key: "workouts-abandoned",
      values: { stillActive: c.abandon.stillActive, starts: c.abandon.starts },
      value: c.abandon.starts === 0 ? { kind: "none" } : { kind: "pct", rate: c.abandon.stillActive / c.abandon.starts },
      status: ev.status,
      reasons: ev.reasons,
      source: "firestore",
    });
  }

  {
    const ev = evaluateProgressiveOverload(c.overload);
    if (c.overload.capped) ev.reasons.push({ key: "scanCapped", values: { count: SCAN_CAP } });
    flows.push({
      key: "progressive-overload",
      values: { withPr: c.overload.withPr, completed: c.overload.completed, poMode: c.overload.poMode },
      value: c.overload.completed === 0 ? { kind: "none" } : { kind: "pct", rate: c.overload.withPr / c.overload.completed },
      status: ev.status,
      reasons: ev.reasons,
      source: "firestore",
    });
  }

  {
    // Quick workouts (#818) ride the same drop semantics as the counted flows: before 2.4.0
    // ships nothing carries `quick_mode`, so both windows are 0 and the tile stays grey —
    // never red for a field that did not exist yet.
    const tile = dropTile("quick-workouts", c.quickWorkouts, { completed: c.overload.completed });
    if (c.quickWorkouts.capped) tile.reasons.push({ key: "scanCapped", values: { count: SCAN_CAP } });
    flows.push(tile);
  }

  flows.push(dropTile("habits", c.habitLogs));
  flows.push(dropTile("nutrition", c.nutritionDays));
  flows.push(dropTile("progress-photos", c.progressPhotos));
  flows.push(dropTile("body-weight", c.bodyWeightUsers));
  flows.push(dropTile("chat", c.activeChats));

  return flows;
}
