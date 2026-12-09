// workout-trend-points.test.ts — gc-fitness#1734 (D2/D7): the one reducer behind «Volumen y
// entrenamientos» and «Sesiones de movilidad». A mobility log goes to the mobility series and
// NEVER to the strength one; empty drafts go nowhere; duration comes from the stored
// `duration_seconds` first.

jest.mock("@/lib/firebase/gc-fitness-admin", () => ({ gcFitnessFirestore: () => null }));

import { reduceWorkoutLogsToTrendPoints } from "../workout-trend-points";

const docOf = (data: Record<string, unknown>) => ({ data: () => data });
const done = (over: Record<string, unknown> = {}) => ({ completed_at: "2026-06-10T10:05:00Z", weight_kg: 50, reps: 10, ...over });

describe("reduceWorkoutLogsToTrendPoints", () => {
  it("splits strength and mobility (top-level kind, then templateSnapshot.kind)", () => {
    const out = reduceWorkoutLogsToTrendPoints(
      [
        docOf({ startedAt: new Date("2026-06-10T10:00:00Z"), completedAt: new Date("2026-06-10T11:00:00Z"), sets: [done(), done()], templateSnapshot: {} }),
        docOf({ startedAt: new Date("2026-06-11T10:00:00Z"), completedAt: new Date("2026-06-11T10:25:00Z"), kind: "mobility", duration_seconds: 1500, sets: [done({ weight_kg: 0, reps: 8 })] }),
        docOf({ startedAt: new Date("2026-06-12T10:00:00Z"), completedAt: new Date("2026-06-12T10:20:00Z"), sets: [], templateSnapshot: { kind: "mobility" } }),
      ],
      "UTC",
    );
    expect(out.strength).toEqual([{ date: "2026-06-10", sets: 2, volumeKg: 1000, durationMinutes: 60 }]);
    expect(out.mobility).toEqual([
      { date: "2026-06-11", sets: 1, volumeKg: 0, durationMinutes: 25 },
      { date: "2026-06-12", sets: 0, volumeKg: 0, durationMinutes: 20 },
    ]);
  });

  it("drops abandoned drafts (no completedAt, no completed set) and logs without a start", () => {
    const out = reduceWorkoutLogsToTrendPoints(
      [
        docOf({ startedAt: new Date("2026-06-10T10:00:00Z"), sets: [{ weight_kg: 50, reps: 10 }] }),
        docOf({ sets: [done()], kind: "mobility" }),
      ],
      "UTC",
    );
    expect(out).toEqual({ strength: [], mobility: [] });
  });

  it("duration: stored seconds win over the completedAt − startedAt span; neither → null", () => {
    const out = reduceWorkoutLogsToTrendPoints(
      [
        docOf({ startedAt: new Date("2026-06-10T10:00:00Z"), completedAt: new Date("2026-06-10T12:00:00Z"), duration_seconds: 600, sets: [] }),
        docOf({ startedAt: new Date("2026-06-11T10:00:00Z"), sets: [done()] }),
      ],
      "UTC",
    );
    expect(out.strength.map((p) => p.durationMinutes)).toEqual([10, null]);
  });
});
