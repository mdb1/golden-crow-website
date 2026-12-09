// workout-trend-points.ts — the ONE read behind the two session-frequency charts of a client
// profile: «Volumen y entrenamientos» (WorkoutTrendsWidget, strength) and «Sesiones de
// movilidad» (MobilitySessionsWidget, gc-fitness#1734 D7).
//
// Both charts want the same 365-day slice of `workout_logs`, reduced to one lightweight point
// per counted session. Before #1734 the strength widget did the read inline; splitting the
// logs by `kind` here means the mobility chart costs no second query — the loader is wrapped
// in React `cache`, so within one request (one profile render) the query runs once and both
// Server Components read from it.
//
// `reduceWorkoutLogsToTrendPoints` is pure and unit-tested: it is where the D2 split lives
// (a mobility log goes to `mobility`, never to `strength`).

import { cache } from "react";

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";
import { FirestoreCollections } from "@/lib/gc-fitness/collections";
import { civilDateFormat } from "@/lib/gc-fitness/civil-date";
import { wireSetVolumeKg } from "@/lib/gc-fitness/live-workout-volume";
import { isMobilityLog } from "@/lib/gc-fitness/workout-kind";

import type { WorkoutTrendPoint } from "./WorkoutTrendsClient";

/** Lookback cap shared by both charts and the `rangeStarts.all` anchor. */
export const TREND_MAX_LOOKBACK_DAYS = 365;
const LOG_FETCH_LIMIT = 500;

export interface WorkoutTrendPointsByKind {
  /** Strength sessions — what «Volumen y entrenamientos» plots. */
  strength: WorkoutTrendPoint[];
  /** Mobility sessions — what «Sesiones de movilidad» plots. */
  mobility: WorkoutTrendPoint[];
}

export interface TrendLogDoc {
  data: () => Record<string, unknown>;
}

function toDate(v: unknown): Date | null {
  if (v && typeof (v as { toDate?: () => Date }).toDate === "function") {
    return (v as { toDate: () => Date }).toDate();
  }
  if (v instanceof Date) return v;
  if (typeof v === "string") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Stored elapsed time (`duration_seconds`, iOS/Android wire; legacy camel fallback), else the
 * completedAt − startedAt span. Whole minutes, or null when neither is known.
 */
function durationMinutesOf(
  data: Record<string, unknown>,
  startedAt: Date,
  completedAt: Date | null,
): number | null {
  const stored = data.duration_seconds ?? data.durationSeconds;
  if (typeof stored === "number" && Number.isFinite(stored) && stored >= 0) {
    return Math.round(stored / 60);
  }
  if (completedAt && completedAt.getTime() >= startedAt.getTime()) {
    return Math.round((completedAt.getTime() - startedAt.getTime()) / 60_000);
  }
  return null;
}

/**
 * Pure: raw `workout_logs` docs → one point per COUNTED session, split by kind.
 *
 * A session counts when it has a `completedAt` stamp or at least one completed set (empty /
 * abandoned drafts never inflate frequency). Volume = Σ `wireSetVolumeKg` over completed sets
 * (the volume twin — every set type contributes, #565/#1307).
 */
export function reduceWorkoutLogsToTrendPoints(
  docs: readonly TrendLogDoc[],
  timezone: string,
): WorkoutTrendPointsByKind {
  const out: WorkoutTrendPointsByKind = { strength: [], mobility: [] };
  for (const doc of docs) {
    const data = doc.data();
    const startedAt = toDate(data.startedAt) ?? toDate(data.createdAt);
    if (!startedAt) continue;

    const rawSets = Array.isArray(data.sets)
      ? (data.sets as Array<Record<string, unknown>>)
      : [];
    let completedSets = 0;
    let volumeKg = 0;
    for (const s of rawSets) {
      const done = Boolean(s.completed_at ?? s.completedAt);
      if (!done) continue;
      completedSets += 1;
      volumeKg += wireSetVolumeKg(s);
    }

    const completedAt = toDate(data.completedAt);
    if (!completedAt && completedSets === 0) continue;

    const point: WorkoutTrendPoint = {
      date: civilDateFormat(startedAt, timezone),
      sets: completedSets,
      volumeKg: Math.round(volumeKg),
      durationMinutes: durationMinutesOf(data, startedAt, completedAt),
    };
    // gc-fitness#1734 (D2) — the split. `isMobilityLog` reads the top-level `kind`, then the
    // frozen `templateSnapshot.kind`; absent ⇒ strength.
    (isMobilityLog(data) ? out.mobility : out.strength).push(point);
  }
  return out;
}

/**
 * One bounded read per (client, timezone) per request: `workout_logs where clientId == X and
 * startedAt >= today−365 orderBy startedAt desc limit 500` on the live (clientId, startedAt
 * DESC) index. Point order is irrelevant downstream — the client re-buckets by civil date.
 */
export const loadWorkoutTrendPoints = cache(
  async (clientId: string, timezone: string): Promise<WorkoutTrendPointsByKind> => {
    const db = gcFitnessFirestore();
    const windowStartDate = new Date(
      Date.now() - TREND_MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
    );
    const snap = await db
      .collection(FirestoreCollections.workoutLogs)
      .where("clientId", "==", clientId)
      .where("startedAt", ">=", windowStartDate)
      .orderBy("startedAt", "desc")
      .limit(LOG_FETCH_LIMIT)
      .get();
    return reduceWorkoutLogsToTrendPoints(snap.docs, timezone);
  },
);
