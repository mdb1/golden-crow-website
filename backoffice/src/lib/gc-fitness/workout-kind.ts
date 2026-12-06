// workout-kind.ts — gc-fitness#1734 (2.4.0, rutinas de movilidad).
//
// TS twin of `GCFitnessCore/Schema/WorkoutKind.swift`, `android/core/.../schema/WorkoutKind.kt`
// and `functions/src/shared/workoutKind.ts`. Same names on the four sides.
//
// WIRE CONTRACT (spec D1):
//   - `kind: "strength" | "mobility"`. ABSENT ⇒ `strength`. Unknown ⇒ `strength` (tolerant
//     decoder, like `visibility`): thousands of old docs are never migrated.
//   - Lives on `workout_templates.kind`, `workout_assignments.templateSnapshot.kind` (frozen from
//     the template) and `workout_logs.templateSnapshot.kind` + `workout_logs.kind` top-level
//     (the apps write the top-level only when it is `mobility`, for count queries).
//   - NEVER write `"strength"`: when a template is strength the key is OMITTED. `kindWireFields`
//     is the one place that encodes that rule for the backoffice writers.
//
// POLICY (spec D2, twin of `WorkoutKindPolicy`): a pure filter at the ENTRY of every counter
// (streaks, weekly ring, roster, pulse, trends, PRs, muscle heatmap). Aggregators never learn
// about kinds — they receive already-filtered lists. Mobility is still SHOWN (with a badge) in
// calendars, feeds and detail views; it just never counts as a workout.

export const WORKOUT_KINDS = ["strength", "mobility"] as const;

export type WorkoutKind = (typeof WORKOUT_KINDS)[number];

export const DEFAULT_WORKOUT_KIND: WorkoutKind = "strength";

/** Tolerant decoder: `"mobility"` → mobility, anything else (absent, unknown, non-string) → strength. */
export function parseWorkoutKind(raw: unknown): WorkoutKind {
  return raw === "mobility" ? "mobility" : DEFAULT_WORKOUT_KIND;
}

type Doc = Record<string, unknown> | null | undefined;

function snapshotKind(doc: Doc): unknown {
  const snapshot = doc?.templateSnapshot;
  if (!snapshot || typeof snapshot !== "object") return undefined;
  return (snapshot as Record<string, unknown>).kind;
}

/** A `workout_templates` doc (or the template-shaped input of a writer). */
export function isMobilityTemplate(doc: Doc): boolean {
  return parseWorkoutKind(doc?.kind) === "mobility";
}

/** A `workout_assignments` doc: the kind is frozen in `templateSnapshot.kind`. */
export function isMobilityAssignment(doc: Doc): boolean {
  return parseWorkoutKind(snapshotKind(doc)) === "mobility";
}

/**
 * A `workout_logs` doc: the top-level `kind` (written only when mobility) wins, then the frozen
 * `templateSnapshot.kind` — a log created before the apps wrote the top-level field still
 * carries the snapshot copy.
 */
export function isMobilityLog(doc: Doc): boolean {
  if (doc?.kind !== undefined && doc?.kind !== null) {
    return parseWorkoutKind(doc.kind) === "mobility";
  }
  return parseWorkoutKind(snapshotKind(doc)) === "mobility";
}

/**
 * The fields a backoffice writer spreads into a template doc for a given kind: `{}` for
 * strength (the key is OMITTED — never `kind: "strength"`), `{ kind: "mobility" }` otherwise.
 */
export function kindWireFields(kind: unknown): { kind: "mobility" } | Record<string, never> {
  return parseWorkoutKind(kind) === "mobility" ? { kind: "mobility" } : {};
}

/** Keeps only the logs that COUNT as workouts (strength). Twin of `WorkoutKindPolicy.counted(logs:)`. */
export function countedLogs<T extends Doc>(docs: readonly T[]): T[] {
  return docs.filter((doc) => !isMobilityLog(doc));
}

/** Keeps only the assignments that COUNT as workouts. Twin of `WorkoutKindPolicy.counted(assignments:)`. */
export function countedAssignments<T extends Doc>(docs: readonly T[]): T[] {
  return docs.filter((doc) => !isMobilityAssignment(doc));
}

/** Only the mobility logs. Twin of `WorkoutKindPolicy.mobility(logs:)`. */
export function mobilityLogs<T extends Doc>(docs: readonly T[]): T[] {
  return docs.filter((doc) => isMobilityLog(doc));
}
