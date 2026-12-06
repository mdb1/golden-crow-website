// coach-pulse-actions.mobility.test.ts — gc-fitness#1734 (D2): the weekly workout bars of the
// coach pulse count STRENGTH only. A scheduled mobility routine is not a workout to be done
// (it must not lower the %), and a completed mobility log is not a workout done (it must not
// raise it). Filtered at the entry, like every other counter.

const mockState: { db: unknown } = { db: null };

jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockState.db,
}));
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentTrainer: jest.fn(async () => ({ uid: "t1", email: "t@x.com" })),
}));
jest.mock("@/lib/gc-fitness/client-roster", () => ({
  listClients: jest.fn(async () => [
    { uid: "c1", email: "c1@x.com", displayName: "One", timezone: "UTC", photoURL: null, pendingProvisioning: false },
    { uid: "c2", email: "c2@x.com", displayName: "Two", timezone: "UTC", photoURL: null, pendingProvisioning: false },
  ]),
}));
jest.mock("@/lib/gc-fitness/trainer-timezone", () => ({
  getTrainerTimezone: jest.fn(async () => "UTC"),
}));

import { getCoachPulse } from "../coach-pulse-actions";
import { FirestoreCollections } from "../collections";
import { civilDateToday } from "../civil-date";

const TODAY = civilDateToday("UTC");
const snap = (docs: unknown[]) => ({ docs, size: docs.length, empty: docs.length === 0 });
const doc = (id: string, data: Record<string, unknown>) => ({ id, data: () => data, get: (f: string) => data[f] });

function makeDb(assignments: unknown[], logs: unknown[]) {
  function makeQuery(coll: string) {
    const q: Record<string, unknown> = {
      where: () => q,
      orderBy: () => q,
      limit: () => q,
      count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }),
      get() {
        if (coll === FirestoreCollections.workoutAssignments) return Promise.resolve(snap(assignments));
        if (coll === FirestoreCollections.workoutLogs) return Promise.resolve(snap(logs));
        return Promise.resolve(snap([]));
      },
    };
    return q;
  }
  return { collection: (name: string) => makeQuery(name) };
}

const strengthAssignment = doc("a-str", { clientId: "c1", trainerId: "t1", scheduledFor: TODAY, status: "completed", templateSnapshot: { name: "Legs" } });
const mobilityAssignment = doc("a-mob", { clientId: "c2", trainerId: "t1", scheduledFor: TODAY, status: "scheduled", templateSnapshot: { name: "Hips", kind: "mobility" } });
const strengthLog = doc("l-str", { clientId: "c1", trainerId: "t1", startedAt: new Date(`${TODAY}T10:00:00Z`), completedAt: new Date(`${TODAY}T11:00:00Z`), sets: [] });
const mobilityLog = doc("l-mob", { clientId: "c2", trainerId: "t1", kind: "mobility", startedAt: new Date(`${TODAY}T10:00:00Z`), completedAt: new Date(`${TODAY}T10:20:00Z`), sets: [], templateSnapshot: { kind: "mobility" } });

beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

it("a scheduled-but-undone mobility routine does not lower the weekly workout %", async () => {
  mockState.db = makeDb([strengthAssignment, mobilityAssignment], [strengthLog]);
  const pulse = await getCoachPulse();
  // Only c1's strength assignment counts: 1 assigned, 1 done → 100 (would be 50 if mobility counted).
  expect(pulse.weekWorkoutPct).toBe(100);
  const today = pulse.workoutDaily.find((d) => d.civilDate === TODAY)!;
  expect([today.numerator, today.denominator]).toEqual([1, 1]);
});

it("a completed mobility log does not count as a workout done", async () => {
  // c2 has a strength assignment but only logged a mobility session → still undone.
  const c2Strength = doc("a-str-2", { clientId: "c2", trainerId: "t1", scheduledFor: TODAY, status: "scheduled", templateSnapshot: { name: "Push" } });
  mockState.db = makeDb([strengthAssignment, c2Strength], [strengthLog, mobilityLog]);
  const pulse = await getCoachPulse();
  const today = pulse.workoutDaily.find((d) => d.civilDate === TODAY)!;
  expect([today.numerator, today.denominator]).toEqual([1, 2]);
  expect(pulse.weekWorkoutPct).toBe(50);
});
