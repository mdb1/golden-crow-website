// schedule-month-actions.kind.test.ts — gc-fitness#1734 (D7): every calendar chip carries the
// assignment's routine kind, read from the frozen `templateSnapshot.kind` (absent ⇒ strength),
// so the month grid can tint / glyph / badge a mobility day without hiding it (D2 «mostrar
// CON badge»).

const mockState: { db: unknown } = { db: null };

jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockState.db,
}));
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentTrainer: jest.fn(async () => ({ uid: "t1", email: "t1@example.com" })),
}));

import { listMonthForClients } from "../schedule-month-actions";
import { FirestoreCollections } from "../collections";

function snap(docs: unknown[]) {
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb: (d: unknown) => void) => docs.forEach(cb) };
}
function doc(id: string, data: Record<string, unknown>) {
  return { id, data: () => data, get: (field: string) => data[field] };
}

function makeDb() {
  function makeQuery(collectionName: string): Record<string, unknown> {
    const q: Record<string, unknown> = {
      doc: (id: string) => ({
        get: async () => {
          const data = collectionName === FirestoreCollections.users && id === "c1" ? { coachId: "t1" } : null;
          return { exists: data !== null, get: (field: string) => data?.[field as keyof typeof data] };
        },
      }),
      where: () => q,
      orderBy: () => q,
      limit: () => q,
      get: async () => {
        if (collectionName === FirestoreCollections.workoutAssignments) {
          return snap([
            doc("a-mob", {
              trainerId: "t1", clientId: "c1", scheduledFor: "2026-06-10", status: "scheduled",
              templateSnapshot: { name: "Hips", kind: "mobility", exercises: [{ exerciseId: "e1", sets: 2 }] },
            }),
            doc("a-str", {
              trainerId: "t1", clientId: "c1", scheduledFor: "2026-06-10", status: "scheduled",
              templateSnapshot: { name: "Legs", exercises: [{ exerciseId: "e2", sets: 3 }] },
            }),
            doc("a-weird", {
              trainerId: "t1", clientId: "c1", scheduledFor: "2026-06-11", status: "scheduled",
              templateSnapshot: { name: "Odd", kind: "yoga" },
            }),
          ]);
        }
        return snap([]);
      },
    };
    return q;
  }
  return { collection: (name: string) => makeQuery(name) };
}

describe("listMonthForClients — MonthWorkoutChip.kind (gc-fitness#1734)", () => {
  beforeEach(() => {
    mockState.db = makeDb();
  });

  it("tags the mobility chip, defaults the rest to strength, and keeps every chip visible", async () => {
    const result = await listMonthForClients({
      monthFirstCivil: "2026-06-01",
      clientIds: ["c1"],
      todayCivil: "2026-06-08",
    });
    const day10 = result.workoutsByDay["2026-06-10"];
    expect(day10.map((c) => [c.templateName, c.kind]).sort()).toEqual([
      ["Hips", "mobility"],
      ["Legs", "strength"],
    ]);
    // Unknown wire value decodes to strength (tolerant twin decoder); the chip is not dropped.
    expect(result.workoutsByDay["2026-06-11"].map((c) => c.kind)).toEqual(["strength"]);
  });
});
