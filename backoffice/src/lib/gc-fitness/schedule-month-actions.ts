"use server";

// schedule-month-actions.ts
//
// Server Actions powering the unified month calendar at /gc-fitness/schedule.
//
// listMonthForClients(monthCivilFirst, clientIds[]) returns a per-day,
// per-client roll-up: workout assignments, workout-log statuses (so we can
// render done/missed/scheduled badges), habits, and habit logs that
// determine each habit's day-by-day status.
//
// Move semantics live alongside the read: moveAssignment(id, scope, newDate)
// implements the three scopes the trainer can pick when dragging a chip:
//   - "one"     : move just this occurrence
//   - "future"  : move this occurrence AND every still-scheduled future
//                 occurrence in the same series, shifting them by the same
//                 day-delta the trainer applied to this occurrence
//   - "all"     : same as "future" but starts from the EARLIEST scheduled
//                 doc in the series, not just from the dragged date

import { FieldValue } from "firebase-admin/firestore";

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { getCurrentAdmin, getCurrentTrainer } from "./auth-helpers";
import { toActionFailure, type ActionResult } from "./action-result";
import { assignedBy } from "./assigned-by";
import { assertOwnsAndCoaches, coachesClientNow, NOT_YOUR_CLIENT } from "./coach-ownership";
import { adminCanViewClientUnderCoach } from "./coachless-user-model";
import { FirestoreCollections } from "./collections";
import { civilDateFormat } from "./civil-date";
import { coachVisibleClientName } from "./client-name";
import { resolveExerciseDocsById } from "./exercise-resolution";
import { CIVIL_DATE_REGEX } from "./workout-assignment-schema";
import { isMobilityAssignment, type WorkoutKind } from "./workout-kind";
import {
  coerceLegacyHabitLogValue,
  logCountsAsCompleted,
  type HabitLogRow,
} from "./habit-compliance";
import type { HabitType } from "./habit-schema";
// quick-260714-m57 (#403) — effective set type for warmup exclusion (a
// set_type-only warmup must be skipped like an is_warmup one).
import { effectiveSetType } from "./set-type";
import { isHabitArchivedOn, effectiveIsoWeekdays } from "./habit-schedule";
import {
  habitQuantityTarget,
  habitQuantityUnit,
  sanitizedQuantity,
  type HabitQuantityUnit,
} from "./habit-quantity";
import { chunkList, mapInBatches } from "./map-in-batches";

const ASSIGNMENTS = FirestoreCollections.workoutAssignments;
const LOGS = FirestoreCollections.workoutLogs;
const HABITS = FirestoreCollections.habits;
const HABIT_LOGS = FirestoreCollections.habitLogs;
/** Firestore's ceiling on the values of one `in` filter. */
const FIRESTORE_IN_LIMIT = 30;
/** #485: upper bound on the clients one calendar load reads (abuse backstop,
 *  well above any real roster's "Select all"). */
const MAX_CALENDAR_CLIENTS = 500;

function timestampMs(raw: unknown): number {
  if (raw && typeof (raw as { toMillis?: () => number }).toMillis === "function") {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (raw && typeof (raw as { toDate?: () => Date }).toDate === "function") {
    return (raw as { toDate: () => Date }).toDate().getTime();
  }
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === "string") {
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

export interface MonthWorkoutChip {
  id: string;
  clientId: string;
  scheduledFor: string; // YYYY-MM-DD
  /**
   * Trainer's ORIGINAL civil-date when the client moved the workout
   * to a different day from the iOS app. Null when the workout still
   * sits where the trainer placed it. Drives the "originalmente X,
   * el cliente lo movió a Y" disclaimer in the chip tooltip.
   */
  originallyScheduledFor: string | null;
  templateName: string;
  templateTag: string | null;
  /** gc-fitness#1734 — `templateSnapshot.kind`, absent ⇒ strength. Drives the chip's own
   *  mobility palette + glyph + «Movilidad» tooltip. */
  kind: WorkoutKind;
  status: "scheduled" | "started" | "completed" | "missed";
  seriesId: string | null;
  recurrenceKind: string | null;
  /** Issue #449 — true when the client created this workout for themselves
   * (issue #392 shape: `trainerId === clientId` + `selfAssigned: true`).
   * Drives the calendar's "created by the client" badge and disables the
   * drag/edit affordances (the coach views but does not manage it). */
  selfAssigned: boolean;
  /** gc-fitness#1504 — authored by a former coach of this client. Marked on the
   * calendar and read-only, like `selfAssigned`: moveAssignment refuses it. */
  inherited: boolean;
  /**
   * #785 — how many exercises the assignment PLANNED. Zero means a free
   * workout ("Entreno libre"): the athlete started with nothing and built it as
   * they went (#541), so the name carries no information at all and the chip
   * has to get it from what was actually performed (`logged` below).
   */
  plannedExercises: number;
  /**
   * #785 — what was actually performed, from the `workout_logs` doc this
   * assignment produced. Null while nothing has been logged.
   *
   * Costs no extra read: the month query already fetches those logs to flip
   * each chip's status, and it fetches whole documents.
   */
  logged: MonthWorkoutLoggedSummary | null;
}

/** #785 — the performed-workout summary a chip can show. */
export interface MonthWorkoutLoggedSummary {
  /** Distinct exercises with at least one logged set. */
  exercises: number;
  sets: number;
  /** Whole minutes, rounded; null when the log carries no duration. */
  durationMinutes: number | null;
  /** Total volume in kg, rounded; null when nothing was weighted. */
  volumeKg: number | null;
}

export interface MonthHabitChip {
  id: string;
  clientId: string;
  civilDate: string;
  habitName: string;
  status: "done" | "missed" | "scheduled";
  /** True when the client created this habit for themselves (issue #400 —
   * `clientOwned: true`, `clientId === trainerId`) rather than the trainer
   * assigning it. The calendar renders a "client-created" badge for these
   * (issue #437). */
  clientOwned: boolean;
  /** gc-fitness#1504 — authored by a former coach of this client (see the workout chip). */
  inherited: boolean;
  /**
   * gc-fitness#1648 — set only for a quantity habit: the day's logged amount (0 when nothing
   * live was logged) against its target, rendered as "3 / 8 vasos". Status stays binary.
   */
  quantity?: { logged: number; target: number; unit: HabitQuantityUnit };
}

export interface MonthCalendarPayload {
  monthStart: string; // YYYY-MM-01
  monthEnd: string; // YYYY-MM-{lastDay}
  // Pre-bucketed per civilDate. The UI iterates the calendar grid and
  // looks up these keys directly — no in-component filtering loop.
  workoutsByDay: Record<string, MonthWorkoutChip[]>;
  habitsByDay: Record<string, MonthHabitChip[]>;
}

function lastDayOfMonth(monthCivilFirst: string): string {
  const [y, m] = monthCivilFirst.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${monthCivilFirst.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

function addCivilDays(civilDate: string, days: number): string {
  const [y, m, d] = civilDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d) + days * 86_400_000);
  return civilDateFormat(shifted, "UTC");
}

function dayDelta(fromCivil: string, toCivil: string): number {
  const [y0, m0, d0] = fromCivil.split("-").map(Number);
  const [y1, m1, d1] = toCivil.split("-").map(Number);
  return Math.round(
    (Date.UTC(y1, m1 - 1, d1) - Date.UTC(y0, m0 - 1, d0)) / 86_400_000,
  );
}

function jsWeekdayFromCivil(civil: string): number {
  const [y, m, d] = civil.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

function statusFromAssignment(
  scheduledFor: string,
  rawStatus: unknown,
  todayCivil: string,
): MonthWorkoutChip["status"] {
  const status = typeof rawStatus === "string" ? rawStatus : "scheduled";
  if (status === "completed" || status === "missed") {
    return status;
  }
  if (status === "started") {
    return "scheduled";
  }
  // scheduled, but in the past → missed (trainer-side visual). We don't
  // mutate the doc here — the calendar's "missed" badge is computed.
  if (scheduledFor < todayCivil) return "missed";
  return "scheduled";
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * #785 — summarize ONE `workout_logs` document for a calendar chip.
 *
 * Reads only what the doc already carries — `sets[]` plus the two totals the
 * app writes at finalize — so it adds no reads and no name hydration. Exercise
 * NAMES are deliberately out: they live in `exercises/{id}` and would turn a
 * month view into dozens of point reads for a subtitle.
 *
 * Distinct exercises are counted by `exerciseId` alone rather than by
 * `(exerciseId, exercise_order)`: a repeated exercise is still ONE exercise to
 * someone reading "¿qué hizo?" from a calendar.
 *
 * NOT exported: this file carries the "use server" directive, and Next only
 * lets such a module export async functions (Server Actions). Exporting this
 * synchronous helper broke `next build` — and therefore the production deploy —
 * while Jest stayed green, because Jest does not enforce the directive.
 */
function summarizeLoggedWorkout(
  data: Record<string, unknown>,
): MonthWorkoutLoggedSummary {
  const sets = Array.isArray(data.sets) ? data.sets : [];
  const exerciseIds = new Set<string>();
  for (const raw of sets) {
    const id = (raw as { exerciseId?: unknown } | null)?.exerciseId;
    if (typeof id === "string" && id.length > 0) exerciseIds.add(id);
  }
  const durationSeconds = finiteNumber(data.duration_seconds);
  const volume = finiteNumber(data.total_volume_kg);
  return {
    exercises: exerciseIds.size,
    sets: sets.length,
    durationMinutes:
      durationSeconds !== null && durationSeconds > 0
        ? Math.max(1, Math.round(durationSeconds / 60))
        : null,
    volumeKg: volume !== null && volume > 0 ? Math.round(volume) : null,
  };
}

function finiteNumberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((n): n is number => typeof n === "number" && Number.isFinite(n))
    : [];
}

function effectiveAssignmentMetric(opts: {
  snapshotExercise: Record<string, unknown>;
  sourceExercise: Record<string, unknown> | undefined;
  durationBySetSeconds: number[];
  durationSeconds: number | null;
}): "reps" | "time" {
  if (opts.snapshotExercise.metric === "time") return "time";
  if (opts.snapshotExercise.metric === "reps") return "reps";
  if (opts.sourceExercise?.metric === "time") return "time";
  if (opts.durationBySetSeconds.length > 0) return "time";
  if (opts.durationSeconds !== null && opts.durationSeconds > 0) return "time";
  return "reps";
}

/**
 * Computes which civil-dates in [monthStart, monthEnd] a habit is
 * scheduled on, based on its `scheduleType` + cadence fields. Mirrors the
 * roster's per-week sum but expanded across the whole month so the UI can
 * render scheduled pills on the right days.
 */
function habitScheduledDays(
  habit: Record<string, unknown>,
  monthStart: string,
  monthEnd: string,
): string[] {
  const scheduleType =
    typeof habit.scheduleType === "string" ? habit.scheduleType : "recurring";
  // Honor the habit's `startsOn` even for one-time habits — that's the
  // single civil date the habit lives on.
  const startsOn =
    typeof habit.startsOn === "string" && habit.startsOn.length > 0
      ? habit.startsOn
      : null;
  const endsOn =
    typeof habit.endsOn === "string" && habit.endsOn.length > 0
      ? habit.endsOn
      : null;
  // No startsOn → derive an implicit start from `createdAt` (Firestore
  // Timestamp). That stops the calendar from rendering a habit as
  // "missed" on every day before it was even created — the bug the
  // operator saw with brand-new "Latita" / "120g prote" habits showing
  // red ⊗ rows on May 1-17 even though they were created on May 28.
  let implicitStart: string | null = null;
  const createdAt = habit.createdAt;
  if (
    createdAt &&
    typeof (createdAt as { toDate?: () => Date }).toDate === "function"
  ) {
    const d = (createdAt as { toDate: () => Date }).toDate();
    if (!Number.isNaN(d.getTime())) {
      implicitStart = civilDateFormat(d, "UTC");
    }
  }

  // Civil dates the trainer removed from this habit's recurrence ("quitar de
  // este día"). Filtered out of every generated occurrence below.
  const skipped = Array.isArray(habit.skippedDates)
    ? new Set((habit.skippedDates as unknown[]).filter((d) => typeof d === "string") as string[])
    : null;

  if (scheduleType === "one-time") {
    const date = startsOn ?? "";
    if (skipped?.has(date)) return [];
    return date && date >= monthStart && date <= monthEnd ? [date] : [];
  }

  const cadence =
    typeof habit.scheduleCadence === "string" ? habit.scheduleCadence : "daily";
  const startDate = startsOn ?? implicitStart ?? monthStart;
  const endDate = endsOn ?? monthEnd;

  const lo = startDate > monthStart ? startDate : monthStart;
  const hi = endDate < monthEnd ? endDate : monthEnd;
  if (lo > hi) return [];

  const out: string[] = [];
  if (cadence === "daily") {
    for (let d = lo; d <= hi; d = addCivilDays(d, 1)) out.push(d);
  } else if (cadence === "weekly") {
    // gc-fitness#1343 — the days as the apps read them (explicit
    // `weekdayFormat:"iso"` marker, else the legacy startsOn heuristic).
    const weekdays = effectiveIsoWeekdays(habit);
    // iOS: 1=Mon..7=Sun ; JS getDay: 0=Sun..6=Sat — map 7→0 otherwise N→N.
    const jsWeekdays = new Set(weekdays.map((n) => (n === 7 ? 0 : n)));
    for (let d = lo; d <= hi; d = addCivilDays(d, 1)) {
      if (jsWeekdays.has(jsWeekdayFromCivil(d))) out.push(d);
    }
  } else if (cadence === "monthly") {
    const monthDays = Array.isArray(habit.scheduleMonthDays)
      ? (habit.scheduleMonthDays as number[])
      : typeof habit.scheduleDayOfMonth === "number"
        ? [habit.scheduleDayOfMonth as number]
        : [];
    const set = new Set(monthDays);
    for (let d = lo; d <= hi; d = addCivilDays(d, 1)) {
      const day = Number(d.slice(8, 10));
      if (set.has(day)) out.push(d);
    }
  }
  // gc-fitness#1622 — archived days are not occurrences (the apps' isActive).
  return out.filter((d) => !skipped?.has(d) && !isHabitArchivedOn(habit, d));
}

export interface AssignmentExercise {
  index: number;
  exerciseId: string;
  exerciseName: string;
  previewUrl: string | null;
  sets: number;
  reps: number;
  rest_seconds: number;
  transition_rest_seconds: number;
  notes: string;
  repsBySet: number[];
  weightBySetKg: number[];
  /**
   * 260610-j67 (issue #159) — the no-weight ("Sin peso") sentinel, twin of
   * iOS `ExerciseRef.hasExplicitNoWeightPrescription` /
   * `ExerciseSnapshot.hasExplicitNoWeightPrescription`. True when the source
   * `weightBySetKg` was an EXPLICIT empty array (reps-only / bodyweight
   * prescription). The normalized `weightBySetKg: number[]` above collapses
   * BOTH legacy-absent and explicit-empty to `[]`, so the read surfaces rely
   * on THIS flag (not array length) to decide whether to hide the kg column.
   */
  hasExplicitNoWeightPrescription: boolean;
  supersetGroup: string | null;
  /**
   * 26-03 — Effective metric snapshotted on the assignment doc. Reads
   * from the per-exercise `metric` field on the templateSnapshot.
   * Missing field decodes to "reps" so legacy assignment docs render
   * the existing Reps column unchanged.
   */
  metric: "reps" | "time";
  /** 26-03 — Per-set duration prescription (seconds) for time-based
   *  exercises. Empty array for reps-based or legacy docs. */
  durationBySetSeconds: number[];
  /** 26-03 — Exercise-level duration fallback (seconds). Null when not
   *  prescribed (reps-based) or unset on a time exercise. */
  durationSeconds: number | null;
  /**
   * quick-260714-m57 (#403) — per-set type prescription (raw wire strings
   * "normal" | "warmup" | "failure" | "dropset"). Positionally coerced on
   * read (unknown entry → "normal"), never filtered — dropping an entry
   * would shift later sets' types to the wrong row. Empty array for legacy
   * docs (all-normal).
   */
  setTypesBySet: string[];
}

export interface AssignmentDetail {
  id: string;
  clientId: string;
  clientName: string;
  /** Coach (logged-in trainer) display name for the share card sub-line.
   *  Resolved from `/users/{trainerId}.displayName`. Null when unavailable
   *  — never a raw UID (the share card omits the coach segment gracefully).
   *  Mirrors `WorkoutLogDetail.coachName` (recent-logs-actions). */
  coachName: string | null;
  scheduledFor: string;
  scheduledTime: string | null;
  status: "scheduled" | "started" | "completed" | "missed";
  templateName: string;
  templateTag: string | null;
  /** gc-fitness#1734 — frozen `templateSnapshot.kind`; the dialog shows a «Movilidad» badge. */
  kind: WorkoutKind;
  meetingNotes: string | null;
  seriesId: string | null;
  recurrence: Record<string, unknown> | null;
  seriesEndDate: string | null;
  exercises: AssignmentExercise[];
  /**
   * The client's MOST RECENT completed set values, per exerciseId — used by the
   * edit dialog to show the coach a "Último: 50kg × 10" hint next to each set
   * row. Per exercise, the array is the non-warmup sets of the latest completed
   * `workout_logs` doc that logged that exercise, sorted by setIndex. Absent
   * when the client has no logged history for the exercise.
   */
  lastLoggedSetsByExerciseId?: Record<
    string,
    Array<{ weightKg: number; reps: number }>
  >;
  /** Issue #449 — true when the client created this workout for themselves
   * (issue #392 shape: `trainerId === clientId`). The detail dialog renders
   * read-only for these (no edit / recurrence / delete CTAs). */
  selfAssigned: boolean;
  /** gc-fitness#1504 — a former coach's: opens read-only, and names no coach. */
  inherited: boolean;
}

export async function getAssignmentDetail(id: string): Promise<AssignmentDetail> {
  const trainer = await getCurrentTrainer();
  const db = gcFitnessFirestore();
  const ref = db.collection(ASSIGNMENTS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("Not found");
  const data = snap.data() as Record<string, unknown>;
  // Issue #449 — mirror `coachCanAccessLog` (recent-logs-actions): the coach
  // may open the detail when they own the assignment OR when it's a client
  // self-assigned workout (issue #392: `trainerId === clientId`) belonging to
  // one of THEIR clients (point-read `users/{clientId}.coachId`). Anything
  // else — including a previous coach's docs (#446) — still throws.
  const isSelfAssigned =
    typeof data.clientId === "string" &&
    data.clientId.length > 0 &&
    data.trainerId === data.clientId;
  // gc-fitness#1504 — a former coach's doc on a client I coach NOW opens too, read-only.
  // The check is the same point-read: it never admits anyone who isn't the current coach.
  const isInherited = assignedBy(data, { coachId: trainer.uid }) === "former";
  if (data.trainerId !== trainer.uid) {
    let allowed = false;
    if ((isSelfAssigned || isInherited) && typeof data.clientId === "string") {
      const clientSnap = await db
        .collection(FirestoreCollections.users)
        .doc(data.clientId)
        .get();
      allowed = clientSnap.exists && clientSnap.get("coachId") === trainer.uid;
    }
    if (!allowed) throw new Error("Not your assignment.");
  } else if (
    // #1503 — authored by me, but the client moved to another coach: not mine
    // to open any more (the month view never lists it — this is a direct id).
    typeof data.clientId === "string" &&
    data.clientId.length > 0 &&
    !(await coachesClientNow(db, trainer.uid, data.clientId))
  ) {
    throw new Error(NOT_YOUR_CLIENT);
  }

  const clientId = typeof data.clientId === "string" ? data.clientId : "";
  let clientName = clientId;
  if (clientId) {
    const userSnap = await db
      .collection(FirestoreCollections.users)
      .doc(clientId)
      .get();
    const userData = userSnap.data() as {
      displayName?: string;
      email?: string;
      coachNickname?: string;
    } | undefined;
    clientName = coachVisibleClientName({
      uid: clientId,
      displayName: userData?.displayName ?? userData?.email ?? clientId,
      email: userData?.email ?? "",
      coachNickname: userData?.coachNickname ?? null,
    });
  }

  // 260529-ltm — the logged-in trainer IS the coach. Resolve their
  // displayName for the share card sub-line. Degrade to null (never a raw
  // UID) when the doc/field is missing — the card omits the coach segment.
  // Mirrors getWorkoutLogDetail's coachName resolution exactly.
  const trainerSnap = await db
    .collection(FirestoreCollections.users)
    .doc(trainer.uid)
    .get();
  const rawCoachName = trainerSnap.get("displayName");
  // gc-fitness#1504 — the share card must not credit the current coach with a former
  // coach's workout.
  const coachName =
    !isInherited && typeof rawCoachName === "string" && rawCoachName.trim().length > 0
      ? rawCoachName.trim()
      : null;

  const snapshot = (data.templateSnapshot ?? {}) as {
    name?: unknown;
    tag?: unknown;
    exercises?: Array<Record<string, unknown>>;
  };
  const rawName = snapshot.name;
  const templateName =
    typeof rawName === "string"
      ? rawName
      : (rawName as { en?: string; es?: string } | undefined)?.en ??
        (rawName as { en?: string; es?: string } | undefined)?.es ??
        "Workout";
  const templateTag =
    typeof snapshot.tag === "string" ? snapshot.tag : null;
  const exercises = Array.isArray(snapshot.exercises) ? snapshot.exercises : [];
  const seriesId = typeof data.seriesId === "string" ? data.seriesId : null;
  let seriesEndDate: string | null = null;
  if (seriesId) {
    // Recurring workout series are write-capped in the assignment actions
    // (MAX_RECURRING_OCCURRENCES), so reading the sibling docs here is bounded.
    const seriesSnap = await db
      .collection(ASSIGNMENTS)
      .where("trainerId", "==", trainer.uid)
      .where("seriesId", "==", seriesId)
      .get();
    for (const seriesDoc of seriesSnap.docs) {
      const seriesData = seriesDoc.data() as { scheduledFor?: unknown };
      const scheduledFor =
        typeof seriesData.scheduledFor === "string"
          ? seriesData.scheduledFor
          : "";
      if (!CIVIL_DATE_REGEX.test(scheduledFor)) continue;
      if (!seriesEndDate || scheduledFor > seriesEndDate) {
        seriesEndDate = scheduledFor;
      }
    }
  }
  const exerciseIds = exercises
    .map((exercise) => exercise.exerciseId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const exerciseMap: Map<string, Record<string, unknown>> =
    exerciseIds.length > 0 ? await resolveExerciseDocsById(db, exerciseIds) : new Map();

  // Q2 — the client's most recent logged set values per exercise, so the edit
  // dialog can hint "Último: 50kg × 10" beside each set. The trainer reads
  // their own client's logs (same access the live session uses).
  const lastLoggedSetsByExerciseId = clientId
    ? await fetchLastLoggedSetsByExercise(db, trainer.uid, clientId)
    : {};

  return {
    id: snap.id,
    clientId,
    clientName,
    coachName,
    scheduledFor: typeof data.scheduledFor === "string" ? data.scheduledFor : "",
    scheduledTime:
      typeof data.scheduledTime === "string" ? data.scheduledTime : null,
    status:
      ((data.status as AssignmentDetail["status"]) ?? "scheduled"),
    templateName,
    templateTag,
    kind: isMobilityAssignment(data) ? "mobility" : "strength",
    meetingNotes:
      typeof data.meetingNotes === "string" ? data.meetingNotes : null,
    seriesId,
    recurrence:
      data.recurrence && typeof data.recurrence === "object"
        ? (data.recurrence as Record<string, unknown>)
        : null,
    seriesEndDate,
    exercises: exercises.map((ex, idx) => {
      const exId = typeof ex.exerciseId === "string" ? ex.exerciseId : "";
      const source = exerciseMap.get(exId);
      const sourceName = source?.name as { en?: string; es?: string } | undefined;
      const nameField = ex.name as { en?: string; es?: string } | string | undefined;
      const exerciseName =
        sourceName?.en ??
        sourceName?.es ??
        (typeof nameField === "string"
          ? nameField
          : nameField?.en ?? nameField?.es ?? exId ?? `Exercise ${idx + 1}`);
      const durationBySetSeconds = finiteNumberArray(ex.durationBySetSeconds);
      const durationSeconds = finiteNumber(ex.durationSeconds);
      const metric = effectiveAssignmentMetric({
        snapshotExercise: ex,
        sourceExercise: source,
        durationBySetSeconds,
        durationSeconds,
      });
      return {
        index: idx,
        exerciseId: exId,
        exerciseName,
        previewUrl:
          typeof source?.gifUrl === "string"
            ? source.gifUrl
            : typeof source?.imageUrl === "string"
              ? (source.imageUrl as string)
              : typeof source?.thumbnailURL === "string"
                ? (source.thumbnailURL as string)
                : typeof ex.gifUrl === "string"
                  ? ex.gifUrl
                  : typeof ex.imageUrl === "string"
                    ? (ex.imageUrl as string)
                    : typeof ex.thumbnailURL === "string"
                      ? (ex.thumbnailURL as string)
                      : null,
        sets:
          typeof ex.sets === "number" && Number.isFinite(ex.sets) ? ex.sets : 3,
        reps:
          typeof ex.reps === "number" && Number.isFinite(ex.reps) ? ex.reps : 0,
        rest_seconds:
          typeof ex.rest_seconds === "number" && Number.isFinite(ex.rest_seconds)
            ? ex.rest_seconds
            : 60,
        transition_rest_seconds:
          typeof ex.transition_rest_seconds === "number" &&
          Number.isFinite(ex.transition_rest_seconds)
            ? ex.transition_rest_seconds
            : 60,
        notes: typeof ex.notes === "string" ? ex.notes : "",
        repsBySet: Array.isArray(ex.repsBySet)
          ? (ex.repsBySet as number[]).filter((n) => Number.isFinite(n))
          : [],
        weightBySetKg: Array.isArray(ex.weightBySetKg)
          ? (ex.weightBySetKg as number[]).filter((n) => Number.isFinite(n))
          : [],
        // 260610-j67 — preserve the no-weight sentinel BEFORE the array
        // collapse above erases it. Explicit empty array = reps-only.
        hasExplicitNoWeightPrescription:
          Array.isArray(ex.weightBySetKg) &&
          (ex.weightBySetKg as unknown[]).length === 0,
        supersetGroup:
          typeof ex.supersetGroup === "string" &&
          ex.supersetGroup.trim().length > 0
            ? ex.supersetGroup.trim()
            : null,
        // 26-03 + #455 — Forgiving metric decode. Snapshot wins when explicit;
        // otherwise inherit time from the source exercise or duration fields so
        // legacy assignment docs don't render time prescriptions as reps/weight.
        metric,
        durationBySetSeconds,
        durationSeconds,
        // quick-260714-m57 (#403) — POSITIONAL coercion (map, never filter).
        setTypesBySet: Array.isArray(ex.setTypesBySet)
          ? (ex.setTypesBySet as unknown[]).map((t) =>
              typeof t === "string" ? t : "normal",
            )
          : [],
      };
    }),
    lastLoggedSetsByExerciseId,
    selfAssigned: isSelfAssigned,
    inherited: isInherited,
  };
}

/**
 * Build `exerciseId → [{ weightKg, reps }]` from the client's MOST RECENT
 * completed `workout_logs`. For each exercise the first (newest) log we see
 * that logged it wins; within that log we keep the non-warmup sets sorted by
 * `set_index`. Ordered by `startedAt DESC` to reuse the existing
 * `(clientId, status, startedAt DESC)` composite index (no new index). Trainer
 * ownership is filtered in memory (trainer-of-record is denormalized on logs).
 */
async function fetchLastLoggedSetsByExercise(
  db: FirebaseFirestore.Firestore,
  trainerUid: string,
  clientId: string,
): Promise<Record<string, Array<{ weightKg: number; reps: number }>>> {
  const HISTORY_LIMIT = 20;
  const out: Record<string, Array<{ weightKg: number; reps: number }>> = {};
  try {
    const snap = await db
      .collection(LOGS)
      .where("clientId", "==", clientId)
      .where("status", "==", "completed")
      .orderBy("startedAt", "desc")
      .limit(HISTORY_LIMIT)
      .get();
    for (const doc of snap.docs) {
      const data = doc.data() as Record<string, unknown>;
      if (data.trainerId !== trainerUid) continue;
      const sets = Array.isArray(data.sets)
        ? (data.sets as Array<Record<string, unknown>>)
        : [];
      // Group this log's working sets by exerciseId. Logs are newest-first, so
      // the FIRST log that has an exercise wins (skip if already populated).
      const byExercise = new Map<
        string,
        Array<{ setIndex: number; weightKg: number; reps: number }>
      >();
      for (const raw of sets) {
        // quick-260714-m57 (#403) — effective-warmup exclusion: a warmup can
        // arrive as `is_warmup:true` (legacy) or as `set_type:"warmup"`.
        if (
          effectiveSetType({
            set_type: typeof raw.set_type === "string" ? raw.set_type : null,
            is_warmup: raw.is_warmup === true,
          }) === "warmup"
        ) {
          continue;
        }
        const exerciseId =
          typeof raw.exerciseId === "string" ? raw.exerciseId : "";
        if (!exerciseId) continue;
        const setIndex =
          typeof raw.set_index === "number" && Number.isFinite(raw.set_index)
            ? raw.set_index
            : 0;
        const weightKg =
          typeof raw.weight_kg === "number" && Number.isFinite(raw.weight_kg)
            ? raw.weight_kg
            : 0;
        const reps =
          typeof raw.reps === "number" && Number.isFinite(raw.reps)
            ? raw.reps
            : 0;
        (byExercise.get(exerciseId) ?? byExercise.set(exerciseId, []).get(exerciseId))!.push(
          { setIndex, weightKg, reps },
        );
      }
      for (const [exerciseId, rows] of byExercise.entries()) {
        if (out[exerciseId]) continue; // an earlier (newer) log already set it
        rows.sort((a, b) => a.setIndex - b.setIndex);
        out[exerciseId] = rows.map((r) => ({
          weightKg: r.weightKg,
          reps: r.reps,
        }));
      }
    }
  } catch {
    // Missing index / rule error — degrade to no history (the hint just won't
    // render). Never block the dialog from loading the prescription itself.
  }
  return out;
}

export interface MonthForClientsInput {
  /** Month mode: any day in the target month (YYYY-MM-01 typical). */
  monthFirstCivil?: string;
  /** Range mode (week / 3-day views): explicit inclusive civil-date bounds. */
  startCivil?: string;
  endCivil?: string;
  clientIds: string[];
  todayCivil: string;
}

export async function listMonthForClients(
  input: MonthForClientsInput,
): Promise<MonthCalendarPayload> {
  const trainer = await getCurrentTrainer();
  // Server Action + Admin SDK (rules bypassed): `clientIds` is caller-supplied,
  // so keep only clients CURRENTLY on the caller's roster
  // (`users/{id}.coachId === uid`, the same check getClientCalendarPeek and
  // getAssignmentDetail make). Foreign / unknown ids are DROPPED rather than
  // thrown: the page passes its roster ids, and one client that just moved to
  // another coach must not break the whole calendar. Point reads, not getAll
  // (getAll fails silently on Vercel). Deduped + capped at
  // MAX_CALENDAR_CLIENTS (#485: was 30, which made "Select all" show N/N
  // chips while loading only 30 clients), so the read fan-out stays bounded.
  const clientIds = await filterClientIdsOnRoster(trainer.uid, input.clientIds);
  return loadMonthForClients({ ...input, clientIds, viewerUid: trainer.uid });
}

async function filterClientIdsOnRoster(
  trainerUid: string,
  clientIds: string[],
): Promise<string[]> {
  const candidates = Array.from(
    new Set(
      clientIds.filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0,
      ),
    ),
  ).slice(0, MAX_CALENDAR_CLIENTS);
  if (candidates.length === 0) return [];
  const users = gcFitnessFirestore().collection(FirestoreCollections.users);
  const owned = await mapInBatches(candidates, 50, async (id) => {
    const snap = await users.doc(id).get();
    return snap.exists && snap.get("coachId") === trainerUid;
  });
  return candidates.filter((_, i) => owned[i]);
}

/**
 * Admin god-mode (READ-ONLY): one client's month calendar. Verifies the client
 * really belongs to `coachUid` — or, via the self-as-coach rule, that
 * `coachUid === clientId` on an active coach-less client — so the URL can't be
 * edited to read across coaches.
 *
 * Read-only by construction: this returns the same payload the coach's calendar
 * renders, but no admin surface ships the move/assign mutations.
 */
export async function listMonthForClientAsAdmin(input: {
  coachUid: string;
  clientId: string;
  monthFirstCivil?: string;
  todayCivil: string;
}): Promise<MonthCalendarPayload> {
  await getCurrentAdmin();
  const db = gcFitnessFirestore();
  const snap = await db
    .collection(FirestoreCollections.users)
    .doc(input.clientId)
    .get();
  const allowed =
    snap.exists &&
    adminCanViewClientUnderCoach({
      coachUidInPath: input.coachUid,
      clientId: input.clientId,
      clientCoachId: typeof snap.get("coachId") === "string" ? snap.get("coachId") : null,
      clientRole: typeof snap.get("role") === "string" ? snap.get("role") : null,
      clientDeleted: snap.get("deleted") === true,
    });
  if (!allowed) {
    throw new Error("Not found");
  }
  return loadMonthForClients({
    monthFirstCivil: input.monthFirstCivil,
    clientIds: [input.clientId],
    todayCivil: input.todayCivil,
    viewerUid: input.coachUid,
  });
}

/**
 * Auth-FREE core of the month calendar. CALLERS MUST GATE — `listMonthForClients`
 * (trainer) and `listMonthForClientAsAdmin` (admin) are the only entry points.
 *
 * `viewerUid` is the uid the assignment chips are filtered against: a doc is
 * admitted when `trainerId === viewerUid` OR it is self-assigned. For a
 * coach-less user the admin path passes their OWN uid, which satisfies BOTH
 * branches (their content carries `trainerId === clientId`) — the same
 * self-as-coach convention the rest of the god-mode drill-down uses.
 */
async function loadMonthForClients(
  input: MonthForClientsInput & { viewerUid: string },
): Promise<MonthCalendarPayload> {
  const db = gcFitnessFirestore();

  // Either an explicit [startCivil, endCivil] range (week / 3-day views) or a
  // whole month derived from monthFirstCivil (default month view). The rest of
  // this function only ever reads monthStart / monthEnd, so both modes share
  // the exact same query + habit-expansion path.
  const monthStart =
    input.startCivil ??
    `${(input.monthFirstCivil ?? input.todayCivil).slice(0, 7)}-01`;
  const monthEnd =
    input.endCivil ?? lastDayOfMonth(`${monthStart.slice(0, 7)}-01`);

  if (input.clientIds.length === 0) {
    return { monthStart, monthEnd, workoutsByDay: {}, habitsByDay: {} };
  }

  // #485: Firestore `in` takes at most 30 values, so every `clientId in`
  // query below runs ONCE PER CHUNK of 30 ids and the docs are merged. The
  // old `slice(0, 30)` dropped clients 31+ silently: "Select all" showed N/N
  // chips selected and the calendar rendered the 31st onward empty.
  const clientIds = input.clientIds.slice(0, MAX_CALENDAR_CLIENTS);
  const idChunks = chunkList(clientIds, FIRESTORE_IN_LIMIT);
  const inChunks = async (
    build: (ids: string[]) => FirebaseFirestore.Query,
  ): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> => {
    const snaps = await Promise.all(idChunks.map((ids) => build(ids).get()));
    return snaps.flatMap((snap) => snap.docs);
  };

  // Pull every assignment in the month for the requested clients.
  // Composite index used: (clientId ASC, scheduledFor ASC) — already
  // deployed. We intentionally omit a redundant trainerId equality from the
  // query: clientIds were already filtered to the viewer's roster by the
  // gated entry points (listMonthForClients drops foreign ids;
  // listMonthForClientAsAdmin runs adminCanViewClientUnderCoach). Rules do NOT
  // apply here — this is the Admin SDK. Adding `trainerId ==` here would
  // require a third-axis composite (trainerId, clientId, scheduledFor) for
  // no gain.
  const [assignDocs, logDocsUnsorted, habitDocs] = await Promise.all([
    inChunks((ids) =>
      db
        .collection(ASSIGNMENTS)
        .where("clientId", "in", ids)
        .where("scheduledFor", ">=", monthStart)
        .where("scheduledFor", "<=", monthEnd),
    ),
    // Same reasoning as the assignments query above: clientIds are roster-
    // scoped on the caller and rules enforce ownership, so the redundant
    // trainerId equality (which would require a new composite index) is
    // dropped. Index used: (clientId, startedAt DESC).
    // limit(200) applies per chunk; the merged docs are re-sorted below.
    inChunks((ids) =>
      db
        .collection(LOGS)
        .where("clientId", "in", ids)
        .orderBy("startedAt", "desc")
        .limit(200),
    ),
    // Issue #437: do NOT add `.where("deleted", "==", false)` here. A Firestore
    // equality filter only matches docs where the field EXISTS — and
    // client-created habits (issue #400) are created WITHOUT a `deleted` field
    // (the rules forbid it at create), so that clause silently dropped every
    // client-created habit. We fetch all habits for the client and filter
    // `deleted === true` in memory below instead. `clientId in` also captures
    // client-created habits, whose `trainerId` is the client's own uid (not the
    // coach's), so no trainerId filter is used here either.
    inChunks((ids) => db.collection(HABITS).where("clientId", "in", ids)),
  ]);
  // Each chunk came back newest-first; restore ONE global newest-first order
  // so "first log seen per assignment" means the same as with a single query.
  const logDocs = [...logDocsUnsorted].sort(
    (a, b) => timestampMs(b.get("startedAt")) - timestampMs(a.get("startedAt")),
  );

  // Build an assignmentId → log status map for the assignment status flip.
  //
  // We key by assignmentId — the log's FK to the exact assignment it logs —
  // NOT by (clientId, day). A workout log is the canonical record of "the
  // client did THIS assignment". Keying by (clientId, day) was a bug: it
  // flipped EVERY assignment on a given day to completed the moment the client
  // logged any single workout that day (e.g. "Piernas B" rendered green/done
  // when it was never completed, just because another workout was logged that
  // day — 260528). `assignmentId` is a required, immutable field on every log.
  const logStatusByAssignment = new Map<string, MonthWorkoutChip["status"]>();
  // #785 — the same pass builds the "what was actually done" summary, because
  // the docs are already here. A free workout's NAME says nothing ("Entreno
  // libre"), so this is the only thing that can answer "¿qué fue eso?" without
  // opening it.
  const loggedByAssignment = new Map<string, MonthWorkoutLoggedSummary>();
  for (const doc of logDocs) {
    const data = doc.data() as {
      assignmentId?: string;
      status?: string;
    };
    const assignmentId =
      typeof data.assignmentId === "string" ? data.assignmentId : "";
    if (!assignmentId) continue;
    const status = data.status === "completed" ? "completed" : "started";
    // "completed" wins over "started" if both exist for the same assignment.
    if (logStatusByAssignment.get(assignmentId) === "completed") continue;
    logStatusByAssignment.set(assignmentId, status);
    loggedByAssignment.set(assignmentId, summarizeLoggedWorkout(doc.data()));
  }

  const workoutsByDay: Record<string, MonthWorkoutChip[]> = {};
  for (const doc of assignDocs) {
    const data = doc.data() as {
      trainerId?: string;
      clientId?: string;
      scheduledFor?: string;
      originallyScheduledFor?: string;
      templateSnapshot?: { name?: unknown; tag?: unknown; kind?: unknown; exercises?: unknown };
      seriesId?: string | null;
      recurrence?: { kind?: string };
      status?: string;
      selfAssigned?: unknown;
    };
    // Issue #449 — client self-assigned workouts (issue #392) carry
    // `trainerId === clientId` (both = client uid). The canonical predicate is
    // that id equality, NOT the `selfAssigned` boolean, so legacy docs without
    // the flag still qualify. Roster scoping still holds: both callers derive
    // `clientIds` from the coach's CURRENT roster (schedule page validates
    // against listClients' `coachId ==` query; getClientCalendarPeek checks
    // `client.coachId === trainer.uid`), so admitting these docs never leaks
    // another coach's clients.
    //
    // gc-fitness#1504 — docs from a PREVIOUS coach (`trainerId === oldCoachUid !==
    // clientId`) were excluded (#446), so the new coach never saw what their client
    // still had on the plan. They come through now, marked `inherited` and read-only.
    // Same roster scoping, so the viewer is the client's coach here (or the client
    // themselves on the admin's self-as-coach path, where a coach's doc IS former).
    const isSelfAssigned =
      typeof data.clientId === "string" &&
      data.clientId.length > 0 &&
      data.trainerId === data.clientId;
    const isInherited = assignedBy(data, { coachId: input.viewerUid }) === "former";
    if (data.trainerId !== input.viewerUid && !isSelfAssigned && !isInherited) continue;
    const clientId = typeof data.clientId === "string" ? data.clientId : "";
    const civil = typeof data.scheduledFor === "string" ? data.scheduledFor : "";
    if (!clientId || !civil) continue;
    const snapName = data.templateSnapshot?.name;
    const templateName =
      typeof snapName === "string"
        ? snapName
        : (snapName as { en?: string; es?: string } | undefined)?.en ??
          (snapName as { en?: string; es?: string } | undefined)?.es ??
          "Workout";
    const tag =
      typeof data.templateSnapshot?.tag === "string"
        ? data.templateSnapshot.tag
        : null;
    const logStatus = logStatusByAssignment.get(doc.id);
    const status: MonthWorkoutChip["status"] = logStatus
      ? logStatus
      : statusFromAssignment(civil, data.status, input.todayCivil);
    const originalCivil =
      typeof data.originallyScheduledFor === "string" &&
      data.originallyScheduledFor.length > 0 &&
      data.originallyScheduledFor !== civil
        ? data.originallyScheduledFor
        : null;
    const chip: MonthWorkoutChip = {
      id: doc.id,
      clientId,
      scheduledFor: civil,
      originallyScheduledFor: originalCivil,
      templateName,
      templateTag: tag,
      kind: isMobilityAssignment(data) ? "mobility" : "strength",
      status,
      seriesId: data.seriesId ?? null,
      recurrenceKind:
        data.recurrence && typeof data.recurrence.kind === "string"
          ? data.recurrence.kind
          : null,
      selfAssigned: isSelfAssigned,
      inherited: isInherited,
      plannedExercises: Array.isArray(data.templateSnapshot?.exercises)
        ? data.templateSnapshot.exercises.length
        : 0,
      logged: loggedByAssignment.get(doc.id) ?? null,
    };
    (workoutsByDay[civil] ??= []).push(chip);
  }
  for (const list of Object.values(workoutsByDay)) {
    list.sort((a, b) => a.templateName.localeCompare(b.templateName));
  }

  // Habits — compute scheduled days per habit, then walk habit_logs to flip
  // each scheduled-day's status to done/missed/scheduled.
  const habitsByClient = new Map<string, Array<Record<string, unknown>>>();
  const habitMetaById = new Map<
    string,
    {
      name: string;
      type: HabitType;
      targetValue: number | undefined;
      clientOwned: boolean;
      inherited: boolean;
      quantityTarget: number | null;
      quantityUnit: HabitQuantityUnit;
    }
  >();
  for (const doc of habitDocs) {
    const data = doc.data() as Record<string, unknown>;
    const clientId = typeof data.clientId === "string" ? data.clientId : "";
    if (!clientId) continue;
    // Issue #437: in-memory soft-delete filter (the query no longer does it —
    // see the habits query note above). Client-created habits have no `deleted`
    // field, so only `deleted === true` is excluded here.
    if (data.deleted === true) continue;
    (habitsByClient.get(clientId) ?? habitsByClient.set(clientId, []).get(clientId))!.push({
      ...data,
      __id: doc.id,
    });
    const rawName = data.name;
    const name =
      typeof rawName === "string"
        ? rawName
        : (rawName as { en?: string; es?: string } | undefined)?.en ??
          (rawName as { en?: string; es?: string } | undefined)?.es ??
          "Habit";
    habitMetaById.set(doc.id, {
      name,
      type: ((typeof data.type === "string" ? data.type : "binary") as HabitType),
      targetValue:
        typeof data.targetValue === "number" ? (data.targetValue as number) : undefined,
      clientOwned: data.clientOwned === true,
      inherited: assignedBy(data, { coachId: input.viewerUid }) === "former",
      quantityTarget: habitQuantityTarget(data.quantityTarget),
      quantityUnit: habitQuantityUnit(data.quantityUnit),
    });
  }

  // 260531-fwc COST: ONE batched habit_logs query for ALL clients' logs in the
  // month (served by the (clientId, civilDate) index) replaces the old per-habit
  // fan-out — one `where(habitId==).limit(200)` query PER habit. `clientId in`
  // mirrors the assignments/habits queries above; civilDate is range-bounded to
  // the month so we read only the days this view renders. Grouped by habitId →
  // (civilDate → latest log) below. Fallback to "all scheduled" on index/rule
  // error (same degrade as the old per-habit try/catch).
  const logByCivilByHabit = new Map<string, Map<string, HabitLogRow>>();
  try {
    const monthHabitLogDocs = await inChunks((ids) =>
      db
        .collection(HABIT_LOGS)
        .where("clientId", "in", ids)
        .where("civilDate", ">=", monthStart)
        .where("civilDate", "<=", monthEnd),
    );
    for (const ldoc of monthHabitLogDocs) {
      const data = ldoc.data() as Record<string, unknown>;
      const habitId = typeof data.habitId === "string" ? data.habitId : "";
      const civil = typeof data.civilDate === "string" ? data.civilDate : "";
      if (!habitId || !civil) continue;
      const row: HabitLogRow = {
        habitId,
        clientId: (data.clientId as string) ?? "",
        civilDate: civil,
        value: coerceLegacyHabitLogValue(data.value),
        unit: typeof data.unit === "string" ? data.unit : undefined,
        ...(typeof data.quantity === "number" ? { quantity: data.quantity } : {}),
        deleted: data.deleted === true,
      };
      let byCivil = logByCivilByHabit.get(habitId);
      if (!byCivil) {
        byCivil = new Map<string, HabitLogRow>();
        logByCivilByHabit.set(habitId, byCivil);
      }
      byCivil.set(civil, row);
    }
  } catch {
    // missing index / rule error — fall through to "all scheduled"
  }

  const habitsByDay: Record<string, MonthHabitChip[]> = {};
  for (const [clientId, habits] of habitsByClient.entries()) {
    for (const habit of habits) {
      const habitId = String(habit.__id);
      const meta = habitMetaById.get(habitId);
      if (!meta) continue;
      const days = habitScheduledDays(habit, monthStart, monthEnd);
      // 260531-fwc: logs precomputed from the single batched month query above
      // (already range-bounded to monthStart..monthEnd).
      const logByCivil =
        logByCivilByHabit.get(habitId) ?? new Map<string, HabitLogRow>();
      for (const civil of days) {
        const log = logByCivil.get(civil);
        const status: MonthHabitChip["status"] = log
          ? logCountsAsCompleted(log, meta.type, meta.targetValue)
            ? "done"
            : civil < input.todayCivil
              ? "missed"
              : "scheduled"
          : civil < input.todayCivil
            ? "missed"
            : "scheduled";
        (habitsByDay[civil] ??= []).push({
          id: `${habitId}:${civil}`,
          clientId,
          civilDate: civil,
          habitName: meta.name,
          status,
          clientOwned: meta.clientOwned,
          inherited: meta.inherited,
          ...(meta.quantityTarget !== null
            ? {
                quantity: {
                  logged: log && log.deleted !== true ? sanitizedQuantity(log.quantity) : 0,
                  target: meta.quantityTarget,
                  unit: meta.quantityUnit,
                },
              }
            : {}),
        });
      }
    }
  }
  for (const list of Object.values(habitsByDay)) {
    list.sort((a, b) => a.habitName.localeCompare(b.habitName));
  }

  return { monthStart, monthEnd, workoutsByDay, habitsByDay };
}

/**
 * Moves a workout assignment to a new civil date. Three scopes mirror the
 * UI's drag-prompt:
 *   - "one"     : single-doc update
 *   - "future"  : shift this + every scheduled future doc in the series by
 *                 the day-delta between origin and target
 *   - "all"     : shift every scheduled doc in the series (regardless of date)
 *
 * Past, started, or completed docs are NEVER moved — the trainer would
 * destroy logged work otherwise.
 */
export async function moveAssignment(input: {
  id: string;
  newScheduledFor: string;
  scope: "one" | "future" | "all";
}): Promise<ActionResult<{ movedCount: number }>> {
  // #513 — RETURN the failure (action-result.ts): a thrown "Not your
  // assignment." reaches a production client as "Minified React error #441".
  // Name and argument shape are unchanged on purpose (#382 deploy skew).
  try {
    return await moveAssignmentOrThrow(input);
  } catch (err) {
    return toActionFailure(err);
  }
}

async function moveAssignmentOrThrow(input: {
  id: string;
  newScheduledFor: string;
  scope: "one" | "future" | "all";
}): Promise<{ ok: true; movedCount: number }> {
  const trainer = await getCurrentTrainer();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.newScheduledFor)) {
    throw new Error("Invalid civil date.");
  }
  const db = gcFitnessFirestore();
  const ref = db.collection(ASSIGNMENTS).doc(input.id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("Not found");
  const existing = snap.data() as {
    trainerId?: string;
    clientId?: string | null;
    scheduledFor?: string;
    seriesId?: string | null;
    status?: string;
  };
  // #1503 — the author, AND only while the client is still theirs.
  await assertOwnsAndCoaches(existing, trainer.uid, db, "Not your assignment.");
  const originDate =
    typeof existing.scheduledFor === "string" ? existing.scheduledFor : "";
  if (!originDate) throw new Error("Origin date missing.");

  if (input.scope === "one" || !existing.seriesId) {
    await ref.update({
      scheduledFor: input.newScheduledFor,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { ok: true, movedCount: 1 };
  }

  // Series move. Fetch every scheduled doc in the series; depending on
  // scope, filter to "from this date onward" or "all".
  const seriesSnap = await db
    .collection(ASSIGNMENTS)
    .where("seriesId", "==", existing.seriesId)
    .where("status", "==", "scheduled")
    .get();
  const delta = dayDelta(originDate, input.newScheduledFor);
  const docs = seriesSnap.docs.filter((doc) => {
    const data = doc.data() as { trainerId?: string; scheduledFor?: string };
    if (data.trainerId !== trainer.uid) return false;
    if (typeof data.scheduledFor !== "string") return false;
    if (input.scope === "future") return data.scheduledFor >= originDate;
    return true;
  });

  const batch = db.batch();
  for (const doc of docs) {
    const data = doc.data() as { scheduledFor?: string };
    const current = typeof data.scheduledFor === "string" ? data.scheduledFor : "";
    if (!current) continue;
    const next = addCivilDays(current, delta);
    batch.update(doc.ref, {
      scheduledFor: next,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
  return { ok: true, movedCount: docs.length };
}
