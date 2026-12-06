// exercise-progress-actions.ts — Per-client per-exercise progress aggregation
// (backlog C4). Mirrors the iOS Progress charts (WorkoutProgressCharts.swift),
// but instead of a single global volume trend it lets the coach pick ONE
// exercise from the client's logged history and chart that exercise's
// progression over time.
//
// METRICS (computed per session, see ExerciseSessionPoint):
//   - topSetWeightKg — heaviest set's weight in the session. The simplest
//     "am I lifting heavier?" signal. PRIMARY metric.
//   - estimatedOneRmKg — best Epley estimate weightKg × (1 + reps/30) across
//     the session's sets. Matches the iOS PR e1RM math. SECONDARY.
//   - volumeKg — Σ (weightKg × reps) over the session's sets for THIS
//     exercise. Tertiary "total work" signal.
// #565: EVERY set type counts (warm-up / failure / drop set alike) — `set_type`
// is a display marker, never a filter. Bodyweight / time-based sets with no
// weight contribute nothing to the weight metrics; a session with no weighted
// set for the exercise is dropped.
//
// READ-COST: ONE Firestore read — `workout_logs where clientId == X and
// startedAt >= today-365 orderBy startedAt desc limit 300`. Reuses the EXISTING
// (clientId, startedAt DESC) composite index the WorkoutTrendsWidget relies on
// (a range filter on the orderBy field needs no new index). Each log's heavy
// sets[] array is reduced to lightweight points on the SERVER so it never
// crosses to the browser; the client only re-filters by date range locally.

import {
  getCurrentAdmin,
  getCurrentTrainer,
  type CurrentTrainer,
} from "@/lib/gc-fitness/auth-helpers";
import { adminCanViewClientUnderCoach } from "@/lib/gc-fitness/coachless-user-model";
import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";
import { readClientUserDoc } from "@/lib/gc-fitness/client-doc-read";
import { FirestoreCollections } from "@/lib/gc-fitness/collections";
import { isMobilityAssignment, isMobilityLog } from "@/lib/gc-fitness/workout-kind";
import { civilDateFormat, civilDateToday } from "@/lib/gc-fitness/civil-date";
import { effectiveSetType, type SetType } from "@/lib/gc-fitness/set-type";
import { wireSetLoadKg } from "@/lib/gc-fitness/live-workout-volume";
import {
  collectExerciseNameVariants,
  searchAliasesFor,
} from "@/lib/gc-fitness/exercise-name-variants";
import {
  PROJECTION_WEEKS,
  buildMuscleGroupWeeks,
  civilWeekStart,
  projectedSetsForAssignment,
  shiftCivilDays,
  type ExerciseMuscleMeta,
  type MuscleGroupWeekPoint,
  type MuscleSetInput,
  type SnapshotExerciseInput,
} from "@/lib/gc-fitness/muscle-group-weeks";

/** A distinct exercise that appears in the client's logged history. */
export interface LoggedExerciseOption {
  exerciseId: string;
  name: string;
  /**
   * #581 — the OTHER language(s) this exercise is known by, for the picker's
   * search only (never displayed). `name` above is a single ES-first pick, so
   * without this the coach could not find "Press de banca" by typing "bench
   * press". Collected from every scanned log's snapshot name plus the
   * `exercises` doc already read for `muscleGroups` — no extra Firestore read.
   * Empty when the exercise is known by exactly one name.
   */
  searchAliases: string[];
  /** How many sessions logged this exercise (helps order the picker). */
  sessionCount: number;
  /**
   * Canonical muscle groups for this exercise (from the `exercises` doc), used
   * by the coach's muscle-group filter. Empty when the exercise doc is missing
   * (e.g. deleted) or carries no groups.
   */
  muscleGroups: string[];
}

/**
 * #574 — ONE logged set of the selected exercise, for the coach's per-session
 * set breakdown ("set 1: 8 reps × 70 kg"). Optional fields are OMITTED when
 * they carry the default so the payload stays small — a plain reps set
 * serializes as `{setIndex, weightKg, reps}`.
 */
export interface ExerciseSetRow {
  /** 0-based wire `set_index`. The DISPLAY label is derived from the set types
   *  via `setDisplayLabels` (Hevy rule: W/F/D letters, normal sets numbered). */
  setIndex: number;
  weightKg: number;
  reps: number;
  /** Present only for time-metric sets. */
  durationSeconds?: number;
  /** Omitted when "normal". */
  setType?: SetType;
  /** Omitted when false — this set matched a row in the log's `prs[]`. */
  isPR?: boolean;
}

/**
 * #574 — one SESSION's logged sets for a single exercise, newest-first in
 * `exerciseSetSessions`. Bounded by `MAX_SET_DETAIL_SESSIONS` per exercise
 * (see the constant) so a heavily-repeated lift can't blow up the payload.
 */
export interface ExerciseSetSession {
  exerciseId: string;
  /** civilDate YYYY-MM-DD of the session start (client timezone). */
  date: string;
  /** `workout_logs` doc id — lets the coach jump to the full session. */
  logId: string;
  sets: ExerciseSetRow[];
}

/** One session's aggregated metrics for a single exercise. */
export interface ExerciseSessionPoint {
  exerciseId: string;
  /** civilDate YYYY-MM-DD of the session start (client timezone). */
  date: string;
  /** Heaviest set weight (kg) in the session; null if unweighted. */
  topSetWeightKg: number | null;
  /** Best Epley estimated 1RM (kg) across the session's sets; null if unweighted. */
  estimatedOneRmKg: number | null;
  /** Σ weightKg × reps over this exercise's sets (every type — #565). */
  volumeKg: number;
}

export type { MuscleGroupWeekPoint };

export interface ClientExerciseProgress {
  clientId: string;
  exercises: LoggedExerciseOption[];
  points: ExerciseSessionPoint[];
  /**
   * #480 — weekly weighted sets + volume per coarse muscle group, for the
   * muscle-group comparison charts. Empty when the client has logged no
   * completed sets in the window.
   */
  muscleGroupWeeks: MuscleGroupWeekPoint[];
  /** Coarse groups with any data in the window, in `COARSE_MUSCLE_GROUPS` order. */
  availableMuscleGroups: string[];
  /**
   * #574 — per-exercise session→sets breakdown, newest session first, for the
   * "Series registradas" list under the chart. Shipped with the SAME single
   * read as everything else, so paging through it costs zero Firestore reads.
   */
  exerciseSetSessions: ExerciseSetSession[];
  /**
   * #574 — exerciseIds whose breakdown hit `MAX_SET_DETAIL_SESSIONS`, so the
   * UI can say the list is truncated instead of silently ending.
   */
  truncatedSetHistoryExerciseIds: string[];
  /**
   * #568 — Monday of the week containing today (client timezone). The chart
   * draws its "today" divider here and anchors the weekly readout on it.
   */
  currentWeekStart: string;
}

/** Firestore reserved-id guard — `.doc(id)` throws on ids matching /^__.*__$/. */
function isReservedId(id: string): boolean {
  return /^__.*__$/.test(id);
}

const MAX_LOOKBACK_DAYS = 365;
const LOG_FETCH_LIMIT = 300;

/**
 * #574 — how many SESSIONS per exercise carry a full set breakdown. The whole
 * breakdown rides the existing single read (no extra Firestore cost, and
 * switching exercise stays instant), so the only thing to bound is the RSC
 * payload: worst case ≈ exercises × 30 × sets-per-session. 30 sessions is
 * ~7 months of a once-a-week lift — well past what "ver más" is for — and the
 * UI tells the coach when a list was truncated (`truncatedSetHistoryExerciseIds`).
 */
const MAX_SET_DETAIL_SESSIONS = 30;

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

function numeric(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function localizedName(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    const loc = value as { es?: unknown; en?: unknown };
    // Spanish-first surface — prefer the ES label when present.
    if (typeof loc.es === "string" && loc.es.trim()) return loc.es.trim();
    if (typeof loc.en === "string" && loc.en.trim()) return loc.en.trim();
  }
  return fallback;
}

/**
 * Read-only: aggregate a client's completed workout logs into per-exercise,
 * per-session progress points + the list of exercises that appear in their
 * history. Trainer-auth gated + per-client ownership checked (defense in depth
 * alongside the Firestore rules).
 */
export async function getClientExerciseProgress(
  clientId: string,
  timezone: string,
): Promise<ClientExerciseProgress> {
  const trainer: CurrentTrainer = await getCurrentTrainer();

  // Ownership gate at the query layer — only read this client's logs when the
  // logged-in trainer owns them (the page already verifies coachId too).
  // #535 — same request-scoped read as the page's gate.
  const clientSnap = await readClientUserDoc(clientId);
  if (!clientSnap.exists || clientSnap.get("coachId") !== trainer.uid) {
    return emptyExerciseProgress(clientId, timezone);
  }

  return loadClientExerciseProgress(clientId, timezone);
}

/**
 * Admin god-mode (READ-ONLY): the same per-exercise progress for ONE client,
 * gated by `adminCanViewClientUnderCoach` — the coach of record, or a coach-less
 * user under the self-as-coach rule (`coachUid === clientId`).
 */
export async function getClientExerciseProgressAsAdmin(
  coachUid: string,
  clientId: string,
  timezone: string,
): Promise<ClientExerciseProgress> {
  await getCurrentAdmin();
  const db = gcFitnessFirestore();
  const clientSnap = await db
    .collection(FirestoreCollections.users)
    .doc(clientId)
    .get();
  const allowed =
    clientSnap.exists &&
    adminCanViewClientUnderCoach({
      coachUidInPath: coachUid,
      clientId,
      clientCoachId:
        typeof clientSnap.get("coachId") === "string" ? clientSnap.get("coachId") : null,
      clientRole: typeof clientSnap.get("role") === "string" ? clientSnap.get("role") : null,
      clientDeleted: clientSnap.get("deleted") === true,
    });
  if (!allowed) {
    return emptyExerciseProgress(clientId, timezone);
  }
  return loadClientExerciseProgress(clientId, timezone);
}

/** The "nothing to show" payload — shared by both gates' deny paths. */
function emptyExerciseProgress(
  clientId: string,
  timezone: string,
): ClientExerciseProgress {
  return {
    clientId,
    exercises: [],
    points: [],
    muscleGroupWeeks: [],
    availableMuscleGroups: [],
    currentWeekStart: civilWeekStart(civilDateToday(timezone)),
    exerciseSetSessions: [],
    truncatedSetHistoryExerciseIds: [],
  };
}

/**
 * Auth-FREE aggregation core. CALLERS MUST GATE — the two exported entry points
 * above are the only ones.
 */
async function loadClientExerciseProgress(
  clientId: string,
  timezone: string,
): Promise<ClientExerciseProgress> {
  const db = gcFitnessFirestore();
  const today = civilDateToday(timezone);
  const currentWeekStart = civilWeekStart(today);

  const windowStartDate = new Date(
    Date.now() - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  );

  // Single bounded read — same (clientId, startedAt DESC) index the workout
  // trends widget uses. orderBy desc + limit keeps the read tiny.
  const snap = await db
    .collection(FirestoreCollections.workoutLogs)
    .where("clientId", "==", clientId)
    .where("startedAt", ">=", windowStartDate)
    .orderBy("startedAt", "desc")
    .limit(LOG_FETCH_LIMIT)
    .get();

  const points: ExerciseSessionPoint[] = [];
  const exerciseMeta = new Map<
    string,
    { name: string; sessionCount: number; hasData: boolean }
  >();

  // #581 — exerciseId → normalized-key → display-cased name, every language
  // variant seen for that exercise across the scanned logs. The display name is
  // one ES-first pick; these are what make the picker searchable in the OTHER
  // language (and by an older name, if the exercise was renamed mid-history).
  const nameVariantsById = new Map<string, Map<string, string>>();
  const rememberNameVariants = (exId: string, rawName: unknown): void => {
    let variants = nameVariantsById.get(exId);
    if (!variants) {
      variants = new Map<string, string>();
      nameVariantsById.set(exId, variants);
    }
    collectExerciseNameVariants(variants, rawName);
  };

  // #480 — every completed set (bodyweight and warm-ups included, #565), tagged
  // with its session civil date + per-set volume, for the muscle-group
  // aggregation. The exercise→muscle-group join happens after the batched
  // exercise read below.
  const muscleSetInputs: MuscleSetInput[] = [];
  const muscleExerciseIds = new Set<string>();

  // #574 — exerciseId → its sessions' set breakdowns. `snap.docs` is already
  // newest-first, so pushing in iteration order keeps each list newest-first
  // and lets the `MAX_SET_DETAIL_SESSIONS` cap drop the OLDEST sessions.
  const setSessionsByExercise = new Map<string, ExerciseSetSession[]>();
  const truncatedSetHistory = new Set<string>();

  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>;

    // gc-fitness#1734 (D2) — a mobility session is not training progress: no points, no
    // per-exercise history, no weekly sets / volume. Filtered at the entry, like every counter.
    if (isMobilityLog(data)) continue;

    // Only completed sessions contribute (a stamped completion or ≥1 completed
    // set). Drops empty/abandoned drafts, matching the workout-trends widget.
    const startedAt = toDate(data.startedAt) ?? toDate(data.createdAt);
    if (!startedAt) continue;

    const rawSets = Array.isArray(data.sets)
      ? (data.sets as Array<Record<string, unknown>>)
      : [];

    // exerciseId → localized name, resolved from the log's templateSnapshot
    // (the same map the workout-log detail builder uses).
    const templateExercises =
      (data.templateSnapshot as { exercises?: Array<Record<string, unknown>> } | undefined)
        ?.exercises ?? [];
    const nameById = new Map<string, string>();
    for (const ex of templateExercises) {
      const exId = typeof ex.exerciseId === "string" ? ex.exerciseId : "";
      if (!exId) continue;
      nameById.set(exId, localizedName(ex.name, exId));
      // #581 — the snapshot name is `{en, es}`; keep BOTH for search even
      // though only one is displayed.
      rememberNameVariants(exId, ex.name);
    }

    const date = civilDateFormat(startedAt, timezone);

    // Per-exercise accumulation within THIS session.
    interface Acc {
      topWeight: number | null;
      bestE1rm: number | null;
      volume: number;
      hasCompleted: boolean;
    }
    const byExercise = new Map<string, Acc>();

    // #574 — this session's set rows per exercise, in wire order. Collected
    // alongside the metric accumulation so the breakdown costs no extra read.
    const setRowsByExercise = new Map<string, ExerciseSetRow[]>();
    // setLogId → true for the sets that earned a PR in this session.
    const prSetLogIds = new Set(
      (Array.isArray(data.prs) ? (data.prs as Array<Record<string, unknown>>) : [])
        .map((pr) => (typeof pr.setLogId === "string" ? pr.setLogId : ""))
        .filter((id) => id.length > 0),
    );

    for (const s of rawSets) {
      const exId = typeof s.exerciseId === "string" ? s.exerciseId : "";
      if (!exId) continue;
      const done = Boolean(s.completed_at ?? s.completedAt);
      if (!done) continue;

      let acc = byExercise.get(exId);
      if (!acc) {
        acc = { topWeight: null, bestE1rm: null, volume: 0, hasCompleted: true };
        byExercise.set(exId, acc);
      } else {
        acc.hasCompleted = true;
      }

      // #565 — EVERY set type counts toward top-set / e1RM / volume /
      // muscle-group attribution (warm-up / failure / drop set alike; mirrors
      // iOS + Android). `set_type` / `is_warmup` are display markers only.
      const weight = numeric(s.weight_kg ?? s.weight);
      const reps = numeric(s.reps);
      // #1197/#1307 — the load a set moved: external weight + the counted
      // fraction of the stamped body weight (twin of WorkoutVolume.setLoadKg;
      // a legacy set without bodyweight_factor counts it at 1.0).
      const load = wireSetLoadKg(s);

      // #480 — per-set volume for the muscle-group charts. Twin of
      // WorkoutVolume.setVolumeKg: a TIME set (duration present) → weight ×
      // (duration/60); otherwise → weight × reps. Bodyweight sets contribute 0
      // volume but still COUNT as a set (weighted set-count is a separate tally).
      const durRaw = s.duration_seconds ?? s.durationSeconds;
      const hasDuration =
        typeof durRaw === "number" ||
        (typeof durRaw === "string" &&
          durRaw.trim() !== "" &&
          Number.isFinite(Number(durRaw)));
      const setVolume = hasDuration
        ? load * (numeric(durRaw) / 60)
        : load * reps;
      muscleSetInputs.push({ date, exerciseId: exId, volumeKg: setVolume });
      muscleExerciseIds.add(exId);

      // #574 — the coach-facing set row. Optional fields are omitted at their
      // default so a plain reps set stays `{setIndex, weightKg, reps}`.
      const row: ExerciseSetRow = {
        setIndex: Math.max(0, Math.trunc(numeric(s.set_index ?? s.setIndex))),
        weightKg: weight,
        reps,
      };
      if (hasDuration) row.durationSeconds = numeric(durRaw);
      const setType = effectiveSetType({
        set_type: typeof s.set_type === "string" ? s.set_type : null,
        setType: typeof s.setType === "string" ? s.setType : null,
        is_warmup: s.is_warmup === true || s.isWarmup === true,
      });
      if (setType !== "normal") row.setType = setType;
      const setLogId = typeof s.id === "string" ? s.id : "";
      if (setLogId && prSetLogIds.has(setLogId)) row.isPR = true;

      const rows = setRowsByExercise.get(exId);
      if (rows) rows.push(row);
      else setRowsByExercise.set(exId, [row]);

      if (weight > 0) {
        acc.topWeight =
          acc.topWeight === null ? weight : Math.max(acc.topWeight, weight);
      }
      if (load > 0 && reps > 0) {
        // Epley: 1RM ≈ load × (1 + reps/30). Matches the apps'
        // `WorkoutVolume.exerciseSummary` (body weight included, #1197).
        const e1rm = load * (1 + reps / 30);
        acc.bestE1rm =
          acc.bestE1rm === null ? e1rm : Math.max(acc.bestE1rm, e1rm);
        acc.volume += load * reps;
      }
    }

    for (const [exId, acc] of byExercise) {
      if (!acc.hasCompleted) continue;
      // `hasData` = this session produced a chartable value (≥1 weighted working
      // set → topWeight non-null, which also implies e1RM/volume are available).
      // Bodyweight-only exercises never set it, so the filter below drops them
      // from the picker — only exercises WITH data show.
      const sessionHasData = acc.topWeight !== null;
      const meta = exerciseMeta.get(exId);
      const name = nameById.get(exId) ?? exId;
      if (meta) {
        meta.sessionCount += 1;
        meta.hasData = meta.hasData || sessionHasData;
        if (meta.name === exId && name !== exId) meta.name = name;
      } else {
        exerciseMeta.set(exId, { name, sessionCount: 1, hasData: sessionHasData });
      }

      points.push({
        exerciseId: exId,
        date,
        topSetWeightKg: acc.topWeight,
        estimatedOneRmKg:
          acc.bestE1rm === null ? null : Math.round(acc.bestE1rm * 10) / 10,
        volumeKg: Math.round(acc.volume),
      });

      // #574 — file this session's set breakdown, newest-first, capped.
      const rows = setRowsByExercise.get(exId);
      if (rows && rows.length > 0) {
        const sessions = setSessionsByExercise.get(exId) ?? [];
        if (sessions.length >= MAX_SET_DETAIL_SESSIONS) {
          truncatedSetHistory.add(exId);
        } else {
          rows.sort((a, b) => a.setIndex - b.setIndex);
          sessions.push({ exerciseId: exId, date, logId: doc.id, sets: rows });
          setSessionsByExercise.set(exId, sessions);
        }
      }
    }
  }

  // Only surface exercises that actually have chartable data (drops
  // bodyweight-only entries the coach can't plot — they carry no weight, so
  // there's nothing to chart even though they DO count as sets).
  const withData = Array.from(exerciseMeta.entries()).filter(
    ([, m]) => m.hasData,
  );
  const withDataIds = new Set(withData.map(([exId]) => exId));

  // #568 — PROJECTION inputs. Second bounded read: the client's still-`scheduled`
  // assignments from today through the last projected week, flattened into
  // prescribed sets off each assignment's frozen `templateSnapshot`. Twin of iOS
  // `ProgressPhotosViewModel.projectedContributions` / Android
  // `MuscleGroupCharts.projectedContributions`.
  //
  // The range filter is on `scheduledFor` alone (plus the clientId equality), so
  // it rides the EXISTING (clientId, scheduledFor) composite index — status is
  // filtered in memory (the window is at most ~5 weeks of assignments). Starting
  // at `today` is what keeps the projection honest: sets already logged this week
  // come from the logs above, and a still-`scheduled` assignment earlier in the
  // week is a MISSED workout, not something to project.
  const projectionEnd = shiftCivilDays(currentWeekStart, 7 * PROJECTION_WEEKS + 6);
  const assignmentSnap = await db
    .collection(FirestoreCollections.workoutAssignments)
    .where("clientId", "==", clientId)
    .where("scheduledFor", ">=", today)
    .where("scheduledFor", "<=", projectionEnd)
    .get();

  const projectedSetInputs: MuscleSetInput[] = [];
  for (const doc of assignmentSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    // Only not-yet-done work is projected — a `started`/`completed`/`missed`
    // assignment is already represented by (or excluded from) the actuals.
    if ((data.status ?? "scheduled") !== "scheduled") continue;
    // gc-fitness#1734 (D2) — a scheduled mobility routine projects no sets either.
    if (isMobilityAssignment(data)) continue;
    const scheduledFor =
      typeof data.scheduledFor === "string" ? data.scheduledFor : "";
    if (!scheduledFor) continue;
    const snapshotExercises =
      (data.templateSnapshot as { exercises?: SnapshotExerciseInput[] } | undefined)
        ?.exercises ?? [];
    if (!Array.isArray(snapshotExercises)) continue;
    for (const input of projectedSetsForAssignment(
      scheduledFor,
      snapshotExercises,
    )) {
      projectedSetInputs.push(input);
      muscleExerciseIds.add(input.exerciseId);
    }
  }

  // Muscle groups for BOTH the per-exercise picker filter AND the #480
  // muscle-group charts. The logs don't carry muscle metadata, so read the
  // `exercises` docs for the (small, distinct) set of logged exercises in ONE
  // batched getAll — bounded by the client's training variety (typically tens
  // of docs), once per page load. We pull `muscleGroups` (picker filter),
  // `primaryMuscleGroup` + `secondaryMuscles` (the #480 attribution weighting).
  // Missing/deleted exercises resolve to nothing and simply don't contribute.
  const exerciseMetaById = new Map<string, ExerciseMuscleMeta>();
  const neededIds = Array.from(
    new Set<string>([...withDataIds, ...muscleExerciseIds]),
  ).filter((id) => id.length > 0 && !isReservedId(id));
  if (neededIds.length > 0) {
    const refs = neededIds.map((exId) =>
      db.collection(FirestoreCollections.exercises).doc(exId),
    );
    const exerciseDocs = await db.getAll(...refs);
    for (const exDoc of exerciseDocs) {
      if (!exDoc.exists) continue;
      // #581 — fold the canonical doc's bilingual name into the search
      // variants. Free (this read already happens for muscleGroups) and it
      // covers logs whose snapshot carried only one language.
      rememberNameVariants(exDoc.id, exDoc.get("name"));
      const mgRaw = exDoc.get("muscleGroups");
      const secRaw = exDoc.get("secondaryMuscles");
      const primaryRaw = exDoc.get("primaryMuscleGroup");
      exerciseMetaById.set(exDoc.id, {
        muscleGroups: Array.isArray(mgRaw)
          ? mgRaw.filter((v): v is string => typeof v === "string")
          : [],
        primaryMuscleGroup:
          typeof primaryRaw === "string" && primaryRaw.trim()
            ? primaryRaw
            : null,
        secondaryMuscles: Array.isArray(secRaw)
          ? secRaw.filter((v): v is string => typeof v === "string")
          : [],
      });
    }
  }
  const muscleById = new Map<string, string[]>();
  for (const [exId, meta] of exerciseMetaById) {
    if (meta.muscleGroups.length > 0) muscleById.set(exId, meta.muscleGroups);
  }

  // #480 — weekly weighted sets + volume per coarse muscle group. Bucket every
  // collected set into its Monday-anchored week, spreading its weighted
  // contribution across each coarse group its exercise trains. #568 adds the
  // projected buckets (current week's remainder + PROJECTION_WEEKS ahead).
  const { muscleGroupWeeks, availableMuscleGroups } = buildMuscleGroupWeeks(
    muscleSetInputs,
    projectedSetInputs,
    exerciseMetaById,
    today,
  );

  // Order exercises by how often they appear (most-trained first), then name.
  const exercises: LoggedExerciseOption[] = withData
    .map(([exerciseId, m]) => ({
      exerciseId,
      name: m.name,
      // #581 — search-only: everything this exercise is called EXCEPT the name
      // already displayed, so the picker matches in Spanish and English alike.
      searchAliases: searchAliasesFor(
        m.name,
        nameVariantsById.get(exerciseId) ?? new Map<string, string>(),
      ),
      sessionCount: m.sessionCount,
      muscleGroups: muscleById.get(exerciseId) ?? [],
    }))
    .sort(
      (a, b) =>
        b.sessionCount - a.sessionCount || a.name.localeCompare(b.name),
    );

  // Drop points for exercises that didn't make the cut so the client payload
  // stays lean (those exercises can never be selected anyway).
  const leanPoints = points.filter((p) => withDataIds.has(p.exerciseId));

  // #574 — same lean-payload rule for the set breakdown: only exercises the
  // picker can actually select ship their sessions.
  const exerciseSetSessions: ExerciseSetSession[] = [];
  for (const [exId, sessions] of setSessionsByExercise) {
    if (!withDataIds.has(exId)) continue;
    exerciseSetSessions.push(...sessions);
  }

  return {
    clientId,
    exercises,
    points: leanPoints,
    muscleGroupWeeks,
    availableMuscleGroups,
    currentWeekStart,
    exerciseSetSessions,
    truncatedSetHistoryExerciseIds: Array.from(truncatedSetHistory).filter((id) =>
      withDataIds.has(id),
    ),
  };
}
