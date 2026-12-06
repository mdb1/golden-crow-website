// recent-logs-actions.mobility.test.ts — gc-fitness#1734 (D2 «mostrar CON badge»): a mobility
// session STAYS in the recent-logs feed and in the workout detail — it is activity the coach
// should see — but it is labelled as mobility so nothing reads it as a training session.
//
// The wire reading matters: the apps write `kind: "mobility"` top-level on the log AND the
// frozen `templateSnapshot.kind`; a log from before the top-level field exists only carries
// the snapshot copy. Both must flag.

const mockState: { db: unknown } = { db: null };

jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockState.db,
}));
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentTrainer: jest.fn(async () => ({ uid: "t1", email: "t@x.com" })),
}));
jest.mock("@/lib/gc-fitness/client-roster", () => ({
  listClients: jest.fn(async () => [
    { uid: "c1", email: "c1@x.com", displayName: "Client One", createdAt: null, timezone: null, photoURL: null, pendingProvisioning: false },
  ]),
}));
jest.mock("@/lib/gc-fitness/trainer-timezone", () => ({
  getTrainerTimezone: jest.fn(async () => "UTC"),
}));

import { getWorkoutLogDetail, listRecentLogsForTrainer } from "../recent-logs-actions";
import { FirestoreCollections } from "../collections";

function snap(docs: unknown[]) {
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb: (d: unknown) => void) => docs.forEach(cb) };
}
function doc(id: string, data: Record<string, unknown>) {
  return { id, exists: true, data: () => data, get: (f: string) => data[f] };
}

const baseLog = {
  clientId: "c1",
  trainerId: "t1",
  status: "completed",
  startedAt: "2026-07-10T10:00:00.000Z",
  completedAt: "2026-07-10T10:30:00.000Z",
  sets: [{ id: "s1", exerciseId: "e1", reps: 8, completed_at: "2026-07-10T10:10:00.000Z" }],
};
const mobilityLog = doc("log-mob", { ...baseLog, kind: "mobility", templateSnapshot: { name: "Caderas", kind: "mobility", exercises: [] } });
const snapshotOnlyMobilityLog = doc("log-mob-snap", { ...baseLog, templateSnapshot: { name: "Hombros", kind: "mobility", exercises: [] } });
const strengthLog = doc("log-str", { ...baseLog, templateSnapshot: { name: "Piernas", exercises: [] } });
const clientUser = doc("c1", { email: "c1@x.com", displayName: "Client One", role: "client", coachId: "t1", timezone: null });

function makeDb(logs: unknown[]) {
  const byPath: Record<string, Record<string, unknown>> = {
    [`${FirestoreCollections.users}/c1`]: { displayName: "Client One", coachId: "t1" },
    [`${FirestoreCollections.users}/t1`]: { displayName: "Coach One" },
  };
  for (const l of logs as Array<{ id: string; data: () => Record<string, unknown> }>) {
    byPath[`${FirestoreCollections.workoutLogs}/${l.id}`] = l.data();
  }
  function makeQuery(collName: string): Record<string, unknown> {
    const q: Record<string, unknown> = {
      where: () => q,
      orderBy: () => q,
      limit: () => q,
      get: async () => {
        if (collName === FirestoreCollections.workoutLogs) return snap(logs);
        if (collName === FirestoreCollections.users) return snap([clientUser]);
        return snap([]);
      },
      doc: (id: string) => ({
        id,
        get: async () => {
          const data = byPath[`${collName}/${id}`];
          return data ? doc(id, data) : { exists: false, id, data: () => ({}), get: () => undefined };
        },
        collection: (sub: string) => makeQuery(`${collName}/${id}/${sub}`),
      }),
    };
    return q;
  }
  return { collection: (name: string) => makeQuery(name), getAll: async () => [] };
}

let errSpy: jest.SpyInstance;
beforeEach(() => {
  mockState.db = makeDb([mobilityLog, snapshotOnlyMobilityLog, strengthLog]);
  errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errSpy.mockRestore());

describe("listRecentLogsForTrainer — mobility sessions in the feed", () => {
  it("keeps every mobility log as a workout row, flagged `kind: mobility` and titled as such", async () => {
    const result = await listRecentLogsForTrainer();
    const rows = result.logs.filter((r) => r.category === "workout");
    expect(rows.map((r) => r.workoutLogId).sort()).toEqual(["log-mob", "log-mob-snap", "log-str"]);
    const byId = new Map(rows.map((r) => [r.workoutLogId, r]));
    expect(byId.get("log-mob")?.workout?.kind).toBe("mobility");
    expect(byId.get("log-mob-snap")?.workout?.kind).toBe("mobility");
    expect(byId.get("log-str")?.workout?.kind).toBe("strength");
    expect(byId.get("log-mob")?.title).toContain("Movilidad completada: Caderas");
    expect(byId.get("log-str")?.title).toContain("Entrenamiento completado: Piernas");
  });
});

describe("getWorkoutLogDetail — kind", () => {
  it("reads the top-level kind, then the snapshot's; absent ⇒ strength", async () => {
    expect((await getWorkoutLogDetail("log-mob")).kind).toBe("mobility");
    expect((await getWorkoutLogDetail("log-mob-snap")).kind).toBe("mobility");
    expect((await getWorkoutLogDetail("log-str")).kind).toBe("strength");
  });
});
