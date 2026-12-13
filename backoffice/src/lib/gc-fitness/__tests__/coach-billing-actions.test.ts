// coach-billing-actions.test.ts — las server actions de la facturación de coaches
// (#586) contra la FakeFirestore. Pinned: la puerta de admin en cada export (y que un
// rechazo no escribe ni llama al callable), el join con /users, que `setBillingStatus`
// sólo toca status/paidAt/note/updatedBy (nunca los números de la function), la regla
// de `paidAt`, el callable `computeCoachBilling` con el ID token del admin y
// `{ month, dryRun: false }`, y el CSV.

jest.mock("firebase-admin/firestore", () =>
  jest.requireActual("@/lib/test-utils/fake-firestore-admin-b").fakeFieldValueModule,
);

const mockGetCurrentAdmin = jest.fn();
const mockGetCurrentAdminIdToken = jest.fn();
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
  getCurrentAdminIdToken: () => mockGetCurrentAdminIdToken(),
}));

const mockDb: { current: unknown } = { current: null };
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockDb.current,
}));

import {
  exportBillingCsv,
  listBillingMonth,
  loadBillingHomeSummary,
  recomputeBillingMonth,
  setBillingStatus,
} from "@/lib/gc-fitness/coach-billing-actions";
import { FakeFirestore, FV_SERVER_TIMESTAMP } from "@/lib/test-utils/fake-firestore-admin-b";

const ADMIN = { uid: "admin-1", email: "admin@example.com", role: "admin" as const, isTrainer: false, roles: ["admin"] };
const NOW = new Date("2026-12-13T15:00:00.000Z"); // → último mes cerrado: 2026-11
const PAID = new Date("2026-12-02T12:00:00.000Z");

let db: FakeFirestore;
const fetchMock = jest.fn();
const realFetch = global.fetch;
const realProject = process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID;

const numbers = (coachId: string, month: string, n: number, amount: number) => ({
  coachId,
  month,
  activeClients: n,
  activeClientIds: Array.from({ length: n }, (_, i) => `${coachId}-c${i}`),
  amountUsd: amount,
  tier1Clients: Math.min(n, 10),
  tier2Clients: Math.max(n - 10, 0),
  computedAt: new Date("2026-12-01T09:00:00.000Z"),
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate", "setTimeout", "setInterval", "queueMicrotask"] });
  db = new FakeFirestore({
    coach_billing_months: {
      "coach-a_2026-11": { ...numbers("coach-a", "2026-11", 12, 22), status: "pendiente", paidAt: null, note: null },
      "coach-b_2026-11": { ...numbers("coach-b", "2026-11", 3, 6), status: "cobrado", paidAt: PAID, note: "MP" },
      "coach-c_2026-11": { ...numbers("coach-c", "2026-11", 5, 10), status: "exento", paidAt: null, note: "amigo" },
      "coach-a_2026-10": { ...numbers("coach-a", "2026-10", 1, 2), status: "cobrado", paidAt: PAID, note: null },
    },
    users: {
      "coach-a": { displayName: "Ana Pérez", email: "ANA@example.com" },
      "coach-b": { displayName: "", email: "bruno@example.com" },
    },
  });
  mockDb.current = db;
  mockGetCurrentAdmin.mockResolvedValue(ADMIN);
  mockGetCurrentAdminIdToken.mockResolvedValue({ uid: ADMIN.uid, idToken: "admin-id-token" });
  process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID = "gcfitness-3476b";
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
  process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID = realProject;
});

describe.each([
  ["listBillingMonth", () => listBillingMonth("2026-11")],
  ["loadBillingHomeSummary", () => loadBillingHomeSummary()],
  ["setBillingStatus", () => setBillingStatus("coach-a_2026-11", "cobrado")],
])("%s — admin gate", (_name, call) => {
  it("rejects a non-admin with Forbidden and writes nothing", async () => {
    mockGetCurrentAdmin.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(call()).rejects.toThrow("Forbidden");
    expect(db.writes).toEqual([]);
  });
});

describe.each([
  ["exportBillingCsv", () => exportBillingCsv("2026-11"), "Forbidden"],
  ["recomputeBillingMonth", () => recomputeBillingMonth("2026-11"), "forbidden"],
])("%s — admin gate (ActionResult)", (_name, call, error) => {
  it("returns { ok: false } for a non-admin, writes nothing and never calls the function", async () => {
    mockGetCurrentAdmin.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(call()).resolves.toEqual({ ok: false, error });
    expect(db.writes).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("listBillingMonth", () => {
  it("returns only that month's rows, joined with /users, sorted by amount, with totals", async () => {
    const r = await listBillingMonth("2026-11");
    expect(r.month).toBe("2026-11");
    expect(r.rows.map((x) => x.coachId)).toEqual(["coach-a", "coach-c", "coach-b"]);
    expect(r.rows[0]).toMatchObject({
      id: "coach-a_2026-11",
      coachName: "Ana Pérez",
      coachEmail: "ana@example.com",
      activeClients: 12,
      tier1Clients: 10,
      tier2Clients: 2,
      amountUsd: 22,
      status: "pendiente",
    });
    expect(r.rows[1]).toMatchObject({ coachId: "coach-c", coachName: "", coachEmail: "" }); // sin /users
    expect(r.rows[2]).toMatchObject({ coachEmail: "bruno@example.com", paidAtISO: PAID.toISOString(), note: "MP" });
    expect(r.totals).toMatchObject({ mrrUsd: 38, cobradoUsd: 6, pendienteUsd: 22, exentoUsd: 10, activeClients: 20, pendientes: 1 });
    expect(db.writes).toEqual([]);
  });

  it("an uncomputed month is empty, and a bad month throws", async () => {
    expect((await listBillingMonth("2026-09")).rows).toEqual([]);
    await expect(listBillingMonth("2026-9")).rejects.toThrow(/Mes inválido/);
  });
});

describe("loadBillingHomeSummary", () => {
  it("summarizes the last closed month (MRR + pendientes)", async () => {
    await expect(loadBillingHomeSummary()).resolves.toEqual({
      month: "2026-11",
      computed: true,
      mrrUsd: 38,
      pendientes: 1,
      pendienteUsd: 22,
    });
  });

  it("says when the month has not been computed", async () => {
    jest.setSystemTime(new Date("2027-02-10T15:00:00.000Z"));
    await expect(loadBillingHomeSummary()).resolves.toMatchObject({ month: "2027-01", computed: false, mrrUsd: 0 });
  });
});

describe("setBillingStatus", () => {
  it("cobrado: stamps paidAt + updatedBy, sets the note, never touches the numbers, logs an operation", async () => {
    await expect(setBillingStatus("coach-a_2026-11", "cobrado", " transferencia ")).resolves.toEqual({ ok: true, status: "cobrado" });
    const updates = db.writesTo("coach_billing_months/");
    expect(updates).toHaveLength(1);
    expect(updates[0].op).toBe("update");
    expect(updates[0].data).toEqual({
      status: "cobrado",
      paidAt: FV_SERVER_TIMESTAMP,
      note: "transferencia",
      updatedBy: "admin-1",
      updatedAt: FV_SERVER_TIMESTAMP,
    });
    const doc = db.doc("coach_billing_months", "coach-a_2026-11");
    expect(doc).toMatchObject({ activeClients: 12, amountUsd: 22, tier1Clients: 10, tier2Clients: 2 });
    const ops = Object.values(db.all("admin_operations"));
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({
      actorUid: "admin-1",
      kind: "billing_status",
      targetUid: "coach-a",
      summary: { id: "coach-a_2026-11", from: "pendiente", to: "cobrado" },
    });
  });

  it("exento / pendiente clear paidAt; note undefined is left alone, '' clears it", async () => {
    await setBillingStatus("coach-b_2026-11", "pendiente");
    expect(db.doc("coach_billing_months", "coach-b_2026-11")).toMatchObject({ status: "pendiente", paidAt: null, note: "MP" });
    await setBillingStatus("coach-b_2026-11", "exento", "");
    expect(db.doc("coach_billing_months", "coach-b_2026-11")).toMatchObject({ status: "exento", paidAt: null, note: null });
  });

  it("re-marking an already-collected row keeps its paidAt (editing the note doesn't move the date)", async () => {
    await setBillingStatus("coach-b_2026-11", "cobrado", "MP — comprobante 123");
    const last = db.writesTo("coach_billing_months/").at(-1);
    expect(last?.data).not.toHaveProperty("paidAt");
    expect(db.doc("coach_billing_months", "coach-b_2026-11")).toMatchObject({ paidAt: PAID, note: "MP — comprobante 123" });
  });

  it("rejects a missing row, a bad id and a bad status without writing", async () => {
    await expect(setBillingStatus("coach-z_2026-11", "cobrado")).rejects.toThrow(/no existe/);
    await expect(setBillingStatus("coach-a", "cobrado")).rejects.toThrow();
    await expect(setBillingStatus("coach-a_2026-11", "pagado" as never)).rejects.toThrow();
    expect(db.writes).toEqual([]);
  });
});

describe("recomputeBillingMonth", () => {
  const okResponse = (result: unknown) => ({ ok: true, status: 200, json: async () => ({ result }) });

  it("POSTs { month, dryRun: false } to the deployed callable with the admin's ID token", async () => {
    fetchMock.mockResolvedValueOnce(
      okResponse({ month: "2026-11", dryRun: false, rows: [], totals: { coaches: 3, activeClients: 20, amountUsd: 38 } }),
    );
    await expect(recomputeBillingMonth("2026-11")).resolves.toEqual({
      ok: true,
      month: "2026-11",
      totals: { coaches: 3, activeClients: 20, amountUsd: 38 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://us-central1-gcfitness-3476b.cloudfunctions.net/computeCoachBilling");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer admin-id-token");
    expect(JSON.parse(init.body)).toEqual({ data: { month: "2026-11", dryRun: false } });
    expect(db.writes).toEqual([]); // los números los escribe la function, no el backoffice
  });

  it("allows the current month, refuses a future one without calling", async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ totals: {} }));
    await expect(recomputeBillingMonth("2026-12")).resolves.toMatchObject({ ok: true });
    await expect(recomputeBillingMonth("2027-01")).resolves.toEqual({ ok: false, error: "invalid_month" });
    await expect(recomputeBillingMonth("nope")).resolves.toEqual({ ok: false, error: "invalid_month" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ ok: false, status: 403, json: async () => ({ error: { status: "PERMISSION_DENIED" } }) }, "forbidden"],
    [{ ok: false, status: 400, json: async () => ({ error: { status: "INVALID_ARGUMENT" } }) }, "invalid_month"],
    [{ ok: false, status: 404, json: async () => { throw new Error("html"); } }, "unavailable"],
    [{ ok: false, status: 500, json: async () => ({ error: { status: "INTERNAL" } }) }, "generic"],
  ])("maps a callable failure to a reason (%#)", async (response, error) => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    fetchMock.mockResolvedValueOnce(response);
    await expect(recomputeBillingMonth("2026-11")).resolves.toEqual({ ok: false, error });
    warn.mockRestore();
  });

  it("a network error is 'unavailable'; a session without admin is 'forbidden'", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    fetchMock.mockRejectedValueOnce(new Error("ECONNRESET"));
    await expect(recomputeBillingMonth("2026-11")).resolves.toEqual({ ok: false, error: "unavailable" });
    mockGetCurrentAdminIdToken.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(recomputeBillingMonth("2026-11")).resolves.toEqual({ ok: false, error: "forbidden" });
    warn.mockRestore();
  });
});

describe("exportBillingCsv", () => {
  it("exports the month's rows with the coach identity", async () => {
    const r = await exportBillingCsv("2026-11");
    if (!r.ok) throw new Error(r.error);
    expect(r.filename).toBe("corvo-facturacion-coaches-2026-11.csv");
    expect(r.count).toBe(3);
    const lines = r.csv.slice(1).trim().split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain("2026-11,coach-a,Ana Pérez,ana@example.com,12,10,2,22,pendiente");
  });

  it("returns { ok: false } for a bad month", async () => {
    await expect(exportBillingCsv("2026/11")).resolves.toMatchObject({ ok: false });
  });
});
