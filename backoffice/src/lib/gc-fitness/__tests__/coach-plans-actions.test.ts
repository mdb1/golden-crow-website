// coach-plans-actions.test.ts — el cupo de clientes por coach (#650) contra la
// FakeFirestore. Pinned: la puerta de admin en cada export (y que un rechazo no
// escribe), la forma exacta de `coach_plans/{coachId}` (updatedBy/updatedAt, la nota
// por spread — nunca `undefined`, que el Admin SDK rechaza), la fila de auditoría,
// y la tabla del admin: trainers + quien tenga clientes/invitaciones/plan, con
// vinculados, pendientes y cupo (3 sin plan). También el lector que usa el portal.

jest.mock("firebase-admin/firestore", () =>
  jest.requireActual("@/lib/test-utils/fake-firestore-admin-b").fakeFieldValueModule,
);

const mockGetCurrentAdmin = jest.fn();
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}));

const mockDb: { current: unknown } = { current: null };
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockDb.current,
}));

import { listCoachPlansForAdmin, setCoachMaxClients } from "@/lib/gc-fitness/coach-plans-actions";
import { readCoachClientUsage } from "@/lib/gc-fitness/coach-plans";
import { FakeFirestore, FV_DELETE, FV_SERVER_TIMESTAMP } from "@/lib/test-utils/fake-firestore-admin-b";

const ADMIN = { uid: "admin-1", email: "admin@example.com", role: "admin" as const, isTrainer: false, roles: ["admin"] };

let db: FakeFirestore;

beforeEach(() => {
  jest.clearAllMocks();
  db = new FakeFirestore({
    users: {
      "coach-a": { role: "trainer", displayName: "Ana Pérez", email: "ANA@example.com", deleted: false },
      "coach-b": { role: "trainer", displayName: "", email: "bruno@example.com" },
      "coach-gone": { role: "trainer", displayName: "Borrado", email: "x@example.com", deleted: true },
      "admin-coach": { role: "admin", displayName: "Admin Coach", email: "boss@example.com" },
      c1: { role: "client", coachId: "coach-a", email: "c1@example.com" },
      c2: { role: "client", coachId: "coach-a", email: "c2@example.com" },
      c3: { role: "client", coachId: "coach-a", email: "c3@example.com", deleted: true },
      c4: { role: "client", coachId: "admin-coach", email: "c4@example.com" },
    },
    user_mirror: {
      "nuevo@example.com": { coachId: "coach-a", email: "nuevo@example.com" },
      "c1@example.com": { coachId: "coach-a", email: "c1@example.com" },
      "b1@example.com": { coachId: "coach-b", email: "b1@example.com" },
    },
    coach_plans: {
      "coach-b": { maxClients: 100, updatedBy: "admin-1", note: "pagó" },
    },
  });
  mockDb.current = db;
  mockGetCurrentAdmin.mockResolvedValue(ADMIN);
});

describe("admin gate", () => {
  it("every export refuses a non-admin before touching Firestore", async () => {
    mockGetCurrentAdmin.mockRejectedValue(new Error("Forbidden"));
    await expect(listCoachPlansForAdmin()).rejects.toThrow("Forbidden");
    await expect(setCoachMaxClients({ coachId: "coach-a", maxClients: 10 })).rejects.toThrow("Forbidden");
    expect(db.writesTo("coach_plans/")).toHaveLength(0);
    expect(db.writesTo("admin_operations/")).toHaveLength(0);
  });
});

describe("setCoachMaxClients", () => {
  it("writes maxClients + updatedBy + updatedAt (merge) and audits the change", async () => {
    await expect(setCoachMaxClients({ coachId: "coach-a", maxClients: 100, note: " pagó diciembre " })).resolves.toEqual({
      ok: true,
      coachId: "coach-a",
      maxClients: 100,
    });
    const [write] = db.writesTo("coach_plans/coach-a");
    expect(write).toMatchObject({
      op: "set",
      data: { maxClients: 100, updatedBy: "admin-1", updatedAt: FV_SERVER_TIMESTAMP, note: "pagó diciembre" },
      options: { merge: true },
    });
    const [audit] = db.writesTo("admin_operations/");
    expect(audit.data).toMatchObject({
      actorUid: "admin-1",
      kind: "coach_plan",
      targetUid: "coach-a",
      status: "success",
      summary: { coachId: "coach-a", from: null, to: 100 },
    });
  });

  it("without a note it does not send the field at all (never undefined)", async () => {
    await setCoachMaxClients({ coachId: "coach-b", maxClients: 50 });
    const [write] = db.writesTo("coach_plans/coach-b");
    expect(Object.keys(write.data ?? {})).not.toContain("note");
    expect(Object.values(write.data ?? {})).not.toContain(undefined);
    expect(db.doc("coach_plans", "coach-b")).toMatchObject({ maxClients: 50, note: "pagó" });
    expect(db.writesTo("admin_operations/")[0].data).toMatchObject({ summary: { from: 100, to: 50 } });
  });

  it("an empty note deletes it", async () => {
    await setCoachMaxClients({ coachId: "coach-b", maxClients: 50, note: "  " });
    expect(db.writesTo("coach_plans/coach-b")[0].data).toMatchObject({ note: FV_DELETE });
    expect(db.doc("coach_plans", "coach-b")).not.toHaveProperty("note");
  });

  it("rejects an invalid cap or coach id without writing", async () => {
    await expect(setCoachMaxClients({ coachId: "coach-a", maxClients: -1 })).rejects.toThrow();
    await expect(setCoachMaxClients({ coachId: "coach-a", maxClients: Number.NaN })).rejects.toThrow();
    await expect(setCoachMaxClients({ coachId: "a/b", maxClients: 3 })).rejects.toThrow();
    expect(db.writesTo("coach_plans/")).toHaveLength(0);
  });
});

describe("listCoachPlansForAdmin", () => {
  it("lists trainers + any uid with clients, with linked, pending and the cap (3 without a plan)", async () => {
    const rows = await listCoachPlansForAdmin();
    const byId = new Map(rows.map((r) => [r.coachId, r]));
    expect(Array.from(byId.keys()).sort()).toEqual(["admin-coach", "coach-a", "coach-b"]);
    expect(byId.get("coach-a")).toMatchObject({
      coachName: "Ana Pérez",
      coachEmail: "ana@example.com",
      linked: 2,
      pending: 1, // c1's mirror is the same person as the linked c1
      used: 3,
      max: 3,
      hasPlan: false,
      atCap: true,
    });
    expect(byId.get("coach-b")).toMatchObject({ linked: 0, pending: 1, max: 100, hasPlan: true, atCap: false, note: "pagó" });
    // El admin que hace de coach aparece aunque su rol no sea trainer.
    expect(byId.get("admin-coach")).toMatchObject({ coachName: "Admin Coach", linked: 1, max: 3 });
    // Los que están en el tope van primero.
    expect(rows[0].coachId).toBe("coach-a");
  });
});

describe("readCoachClientUsage (the portal + the provisionClient gate)", () => {
  it("counts one coach's linked + pending against their cap", async () => {
    await expect(readCoachClientUsage("coach-a", db as unknown as FirebaseFirestore.Firestore)).resolves.toEqual({
      linked: 2,
      pending: 1,
      used: 3,
      max: 3,
      remaining: 0,
      atCap: true,
    });
    await expect(readCoachClientUsage("coach-b", db as unknown as FirebaseFirestore.Firestore)).resolves.toMatchObject({
      used: 1,
      max: 100,
      atCap: false,
    });
  });
});
