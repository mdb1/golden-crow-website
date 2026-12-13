// coach-crm-actions.test.ts — las server actions del CRM de coaches (#584) contra
// la FakeFirestore. Pinned: la puerta de admin en cada export (y que un rechazo no
// escribe nada), el dedupe por instagram/email/whatsapp, que `activo` sólo se
// alcanza por conversión, qué actividad deja cada verbo, el sello de
// `lastContactAt`, el plan de importación (crear / duplicar / inválida) con las
// dos políticas, la exportación filtrada y el bloque «vence hoy».

jest.mock("firebase-admin/firestore", () =>
  jest.requireActual("@/lib/test-utils/fake-firestore-admin-b").fakeFieldValueModule,
);

const mockGetCurrentAdmin = jest.fn();
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}));

const mockDb: { current: unknown } = { current: null };
const mockAuth = { getUserByEmail: jest.fn() };
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockDb.current,
  gcFitnessAuth: () => mockAuth,
}));

// `addCoachEmailToAllowlist` es la acción REAL del home del admin; se mockea para
// pinear que la conversión la llama con el email del lead (su propia suite ya la cubre).
const mockAddAllowlist = jest.fn(async (email: unknown) => ({ ok: true as const, email: String(email) }));
jest.mock("@/lib/gc-fitness/admin-actions", () => ({
  addCoachEmailToAllowlist: (email: unknown) => mockAddAllowlist(email),
}));

import {
  addCoachCrmNote,
  commitCoachCrmImport,
  convertCoachCrmLeadToCoach,
  createCoachCrmLead,
  exportCoachCrmCsv,
  getCoachCrmLead,
  listCoachCrmLeads,
  loadCoachCrmDueToday,
  logCoachCrmContact,
  previewCoachCrmImport,
  setCoachCrmFollowUp,
  setCoachCrmLeadStatus,
  updateCoachCrmLead,
} from "@/lib/gc-fitness/coach-crm-actions";
import { EMPTY_COACH_CRM_FILTERS } from "@/lib/gc-fitness/coach-crm-model";
import { FakeFirestore, FV_SERVER_TIMESTAMP } from "@/lib/test-utils/fake-firestore-admin-b";

const ADMIN = { uid: "admin-1", email: "admin@example.com", role: "admin" as const, isTrainer: false, roles: ["admin"] };
const TZ = "America/Argentina/Buenos_Aires";
const NOW = new Date("2026-12-20T15:00:00.000Z"); // 12:00 en Buenos Aires

let db: FakeFirestore;

const ANA = "lead-ana";
const BRUNO = "lead-bruno";
const CARLA = "lead-carla";

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate", "setTimeout", "setInterval", "queueMicrotask"] });
  db = new FakeFirestore({
    coach_crm_leads: {
      [ANA]: {
        name: "Ana Pérez",
        brand: "Studio AP",
        city: "Córdoba",
        instagram: "anaperez.fit",
        whatsapp: "+5493515555555",
        email: "ana@example.com",
        clientsEstimate: 12,
        estimatedMonthlyUsd: 22,
        source: "instagram",
        status: "contactado",
        owner: "admin@example.com",
        nextFollowUpAt: new Date("2026-12-19T12:00:00.000Z"), // vencido
        lastContactAt: null,
        notes: "",
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
      [BRUNO]: {
        name: "Bruno",
        instagram: "bruno.fit",
        email: null,
        whatsapp: null,
        source: "referido",
        status: "nuevo",
        owner: "otro@example.com",
        nextFollowUpAt: new Date("2026-12-25T12:00:00.000Z"),
        notes: "",
        updatedAt: "2026-12-11T00:00:00.000Z",
      },
      [CARLA]: {
        name: "Carla",
        email: "carla@example.com",
        source: "evento",
        status: "prueba",
        owner: "admin@example.com",
        nextFollowUpAt: new Date("2026-12-20T12:00:00.000Z"), // hoy
        notes: "",
        updatedAt: "2026-12-12T00:00:00.000Z",
      },
    },
    [`coach_crm_leads/${ANA}/activities`]: {
      a1: { type: "created", toStatus: "nuevo", createdAt: "2026-12-01T00:00:00.000Z", createdBy: "admin-1", createdByEmail: "admin@example.com" },
    },
  });
  mockDb.current = db;
  mockGetCurrentAdmin.mockResolvedValue(ADMIN);
  mockAuth.getUserByEmail.mockRejectedValue(Object.assign(new Error("auth/user-not-found"), { code: "auth/user-not-found" }));
});

afterEach(() => {
  jest.useRealTimers();
});

const activitiesOf = (id: string) => Object.values(db.all(`coach_crm_leads/${id}/activities`));
const lastActivity = (id: string) => {
  const list = db.writesTo(`coach_crm_leads/${id}/activities/`);
  return list[list.length - 1]?.data;
};

describe.each([
  ["listCoachCrmLeads", () => listCoachCrmLeads(EMPTY_COACH_CRM_FILTERS, TZ)],
  ["loadCoachCrmDueToday", () => loadCoachCrmDueToday(TZ)],
  ["getCoachCrmLead", () => getCoachCrmLead(ANA)],
  ["createCoachCrmLead", () => createCoachCrmLead({ name: "X" })],
  ["updateCoachCrmLead", () => updateCoachCrmLead(ANA, { name: "X" })],
  ["setCoachCrmLeadStatus", () => setCoachCrmLeadStatus({ id: ANA, status: "demo" })],
  ["addCoachCrmNote", () => addCoachCrmNote({ id: ANA, note: "hola" })],
  ["logCoachCrmContact", () => logCoachCrmContact({ id: ANA, channel: "whatsapp" })],
  ["setCoachCrmFollowUp", () => setCoachCrmFollowUp({ id: ANA, nextFollowUpOn: "2026-12-30" })],
  ["convertCoachCrmLeadToCoach", () => convertCoachCrmLeadToCoach({ id: ANA })],
])("%s — admin gate", (_name, call) => {
  it("rejects a non-admin with Forbidden and writes nothing", async () => {
    mockGetCurrentAdmin.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(call()).rejects.toThrow("Forbidden");
    expect(db.writes).toEqual([]);
    expect(mockAddAllowlist).not.toHaveBeenCalled();
  });
});

describe.each([
  ["previewCoachCrmImport", () => previewCoachCrmImport("name\nX")],
  ["commitCoachCrmImport", () => commitCoachCrmImport({ csvText: "name\nX", duplicates: "skip" })],
  ["exportCoachCrmCsv", () => exportCoachCrmCsv(EMPTY_COACH_CRM_FILTERS, TZ)],
])("%s — admin gate (ActionResult)", (_name, call) => {
  it("returns { ok: false } for a non-admin and writes nothing", async () => {
    mockGetCurrentAdmin.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(call()).resolves.toEqual({ ok: false, error: "Forbidden" });
    expect(db.writes).toEqual([]);
  });
});

describe("listCoachCrmLeads / loadCoachCrmDueToday", () => {
  it("returns the funnel, the owners/cities and the filtered rows in follow-up order", async () => {
    const r = await listCoachCrmLeads(EMPTY_COACH_CRM_FILTERS, TZ);
    expect(r.leads.map((l) => l.id)).toEqual([ANA, CARLA, BRUNO]);
    expect(r.total).toBe(3);
    expect(r.counts).toMatchObject({ contactado: 1, nuevo: 1, prueba: 1, activo: 0 });
    expect(r.owners).toEqual(["admin@example.com", "otro@example.com"]);
    expect(r.cities).toEqual(["Córdoba"]);
    expect(r.truncated).toBe(false);
    expect(r.todayCivil).toBe("2026-12-20");
    expect(r.leads[0]).toMatchObject({ estimatedMonthlyUsd: 22, nextFollowUpAtISO: "2026-12-19T12:00:00.000Z" });

    const due = await listCoachCrmLeads({ ...EMPTY_COACH_CRM_FILTERS, dueToday: true }, TZ);
    expect(due.leads.map((l) => l.id)).toEqual([ANA, CARLA]);
    expect(due.counts.nuevo).toBe(1); // el embudo no se filtra

    expect(db.writes).toEqual([]);
  });

  it("lists today's + overdue follow-ups for the admin home", async () => {
    const due = await loadCoachCrmDueToday(TZ);
    expect(due.count).toBe(2);
    expect(due.top.map((l) => l.id)).toEqual([ANA, CARLA]);
  });

  it("getCoachCrmLead returns the lead with its activities, null when missing", async () => {
    const detail = await getCoachCrmLead(ANA);
    expect(detail?.lead.name).toBe("Ana Pérez");
    expect(detail?.activities).toHaveLength(1);
    expect(detail?.activities[0]).toMatchObject({ type: "created", toStatus: "nuevo" });
    expect(await getCoachCrmLead("nope")).toBeNull();
  });
});

describe("createCoachCrmLead", () => {
  it("writes the normalized doc, derives the estimate, stamps, and leaves created activity + operation", async () => {
    const { id } = await createCoachCrmLead({
      name: " Dani  Gómez ",
      instagram: "@Dani.Fit",
      whatsapp: "11 4444 4444",
      email: "DANI@example.com",
      clientsEstimate: "15",
      source: "evento",
      nextFollowUpOn: "2026-12-22",
    });
    const doc = db.doc("coach_crm_leads", id);
    expect(doc).toMatchObject({
      name: "Dani Gómez",
      instagram: "dani.fit",
      whatsapp: "+541144444444",
      email: "dani@example.com",
      clientsEstimate: 15,
      estimatedMonthlyUsd: 25,
      source: "evento",
      status: "nuevo",
      owner: "admin@example.com",
      coachUid: null,
      createdAt: FV_SERVER_TIMESTAMP,
      createdBy: "admin-1",
      updatedAt: FV_SERVER_TIMESTAMP,
      updatedBy: "admin-1",
    });
    expect((doc?.nextFollowUpAt as Date).toISOString()).toBe("2026-12-22T12:00:00.000Z");
    expect(activitiesOf(id)).toEqual([expect.objectContaining({ type: "created", toStatus: "nuevo", createdByEmail: "admin@example.com" })]);
    expect(Object.values(db.all("admin_operations"))).toEqual([
      expect.objectContaining({ kind: "crm_lead_create", actorUid: "admin-1", targetUid: id, status: "success" }),
    ]);
  });

  it("refuses a duplicate by instagram, email or whatsapp and writes nothing", async () => {
    await expect(createCoachCrmLead({ name: "Otra", instagram: "https://instagram.com/AnaPerez.fit" })).rejects.toThrow(/Instagram/);
    await expect(createCoachCrmLead({ name: "Otra", email: "Ana@Example.com" })).rejects.toThrow(/email/);
    await expect(createCoachCrmLead({ name: "Otra", whatsapp: "+54 9 351 555 5555" })).rejects.toThrow(/WhatsApp/);
    expect(db.writes).toEqual([]);
  });

  it("refuses an invalid payload with the zod message", async () => {
    await expect(createCoachCrmLead({ name: "" })).rejects.toThrow(/nombre/i);
    expect(db.writes).toEqual([]);
  });
});

describe("updateCoachCrmLead", () => {
  it("rewrites the editable fields, re-derives the estimate and notes what changed", async () => {
    await updateCoachCrmLead(ANA, { name: "Ana Pérez", city: "Rosario", clientsEstimate: "30", source: "instagram", owner: "" });
    expect(db.doc("coach_crm_leads", ANA)).toMatchObject({
      city: "Rosario",
      clientsEstimate: 30,
      estimatedMonthlyUsd: 40,
      instagram: null,
      owner: "admin@example.com", // conserva el owner cuando el form lo deja vacío
      status: "contactado",
      updatedBy: "admin-1",
    });
    expect(lastActivity(ANA)).toMatchObject({ type: "updated", note: expect.stringContaining("city") });
  });

  it("refuses to take another lead's identity", async () => {
    await expect(updateCoachCrmLead(BRUNO, { name: "Bruno", email: "ana@example.com" })).rejects.toThrow(/email/);
    expect(db.writes).toEqual([]);
  });

  it("throws on an unknown lead", async () => {
    await expect(updateCoachCrmLead("nope", { name: "X" })).rejects.toThrow("Lead not found.");
  });
});

describe("setCoachCrmLeadStatus", () => {
  it("moves the lead and records from → to", async () => {
    const r = await setCoachCrmLeadStatus({ id: ANA, status: "demo", note: "demo el jueves" });
    expect(r).toEqual({ ok: true, status: "demo" });
    expect(db.doc("coach_crm_leads", ANA)).toMatchObject({ status: "demo", updatedBy: "admin-1" });
    expect(lastActivity(ANA)).toMatchObject({ type: "status", fromStatus: "contactado", toStatus: "demo", note: "demo el jueves" });
    expect(Object.values(db.all("admin_operations"))[0]).toMatchObject({ kind: "crm_lead_status", summary: { from: "contactado", to: "demo" } });
  });

  it("never reaches activo by hand, and refuses a no-op", async () => {
    await expect(setCoachCrmLeadStatus({ id: ANA, status: "activo" })).rejects.toThrow(/Convertir en coach/);
    await expect(setCoachCrmLeadStatus({ id: ANA, status: "contactado" })).rejects.toThrow(/ya está/);
    await expect(setCoachCrmLeadStatus({ id: ANA, status: "bogus" })).rejects.toThrow();
    expect(db.writes).toEqual([]);
  });
});

describe("addCoachCrmNote / logCoachCrmContact / setCoachCrmFollowUp", () => {
  it("adds a note activity and touches updatedAt", async () => {
    await addCoachCrmNote({ id: ANA, note: "  Le gustó la demo  " });
    expect(lastActivity(ANA)).toMatchObject({ type: "note", note: "Le gustó la demo" });
    expect(db.doc("coach_crm_leads", ANA)?.updatedAt).toBe(FV_SERVER_TIMESTAMP);
    await expect(addCoachCrmNote({ id: ANA, note: "   " })).rejects.toThrow(/vacía/);
  });

  it("logContact stamps lastContactAt, advances nuevo → contactado and records the channel", async () => {
    const r = await logCoachCrmContact({ id: BRUNO, channel: "instagram" });
    expect(r).toEqual({ ok: true, status: "contactado" });
    expect(db.doc("coach_crm_leads", BRUNO)).toMatchObject({ lastContactAt: FV_SERVER_TIMESTAMP, status: "contactado" });
    expect(lastActivity(BRUNO)).toMatchObject({ type: "contact", channel: "instagram", fromStatus: "nuevo", toStatus: "contactado" });

    // Un lead más adelante en el embudo conserva su estado.
    await logCoachCrmContact({ id: CARLA, channel: "email" });
    expect(db.doc("coach_crm_leads", CARLA)?.status).toBe("prueba");
    expect(lastActivity(CARLA)).toMatchObject({ type: "contact", channel: "email", fromStatus: null, toStatus: null });
  });

  it("setFollowUp stores UTC noon of the civil day, or clears it", async () => {
    await setCoachCrmFollowUp({ id: ANA, nextFollowUpOn: "2026-12-30" });
    expect((db.doc("coach_crm_leads", ANA)?.nextFollowUpAt as Date).toISOString()).toBe("2026-12-30T12:00:00.000Z");
    await setCoachCrmFollowUp({ id: ANA, nextFollowUpOn: "" });
    expect(db.doc("coach_crm_leads", ANA)?.nextFollowUpAt).toBeNull();
    await expect(setCoachCrmFollowUp({ id: ANA, nextFollowUpOn: "30/12/2026" })).rejects.toThrow(/Fecha/);
  });
});

describe("convertCoachCrmLeadToCoach", () => {
  it("allowlists the email, sets activo + coachUid when the user exists, and logs converted", async () => {
    mockAuth.getUserByEmail.mockResolvedValueOnce({ uid: "coach-ana" });
    const r = await convertCoachCrmLeadToCoach({ id: ANA });
    expect(r).toEqual({ ok: true, email: "ana@example.com", coachUid: "coach-ana" });
    expect(mockAddAllowlist).toHaveBeenCalledWith("ana@example.com");
    expect(db.doc("coach_crm_leads", ANA)).toMatchObject({ status: "activo", coachUid: "coach-ana" });
    expect(lastActivity(ANA)).toMatchObject({ type: "converted", fromStatus: "contactado", toStatus: "activo", note: "uid coach-ana" });
    expect(Object.values(db.all("admin_operations"))[0]).toMatchObject({ kind: "crm_lead_convert", summary: { email: "ana@example.com", coachUid: "coach-ana" } });
  });

  it("leaves coachUid null when the coach has not signed in yet", async () => {
    const r = await convertCoachCrmLeadToCoach({ id: CARLA });
    expect(r).toEqual({ ok: true, email: "carla@example.com", coachUid: null });
    expect(db.doc("coach_crm_leads", CARLA)).toMatchObject({ status: "activo", coachUid: null });
  });

  it("needs an email and refuses a lead that is already a coach", async () => {
    await expect(convertCoachCrmLeadToCoach({ id: BRUNO })).rejects.toThrow(/email/);
    expect(mockAddAllowlist).not.toHaveBeenCalled();
    expect(db.writes).toEqual([]);
    await convertCoachCrmLeadToCoach({ id: CARLA });
    await expect(convertCoachCrmLeadToCoach({ id: CARLA })).rejects.toThrow(/ya es coach/);
  });
});

const CSV = [
  "name,brand,city,instagram,whatsapp,email,clients_estimate,source,status,next_follow_up,notes",
  "Dani Gómez,Box DG,Mendoza,@dani.fit,,dani@example.com,8,instagram,respondio,2026-12-28,quiere probar",
  "Ana P.,,,,+54 9 351 555 5555,,20,referido,,,vista en un evento", // duplica a ANA por whatsapp
  "Eva,,,,,eva@example.com,no-es-numero,,,,", // inválida (clientsEstimate)
  "Fer,,,@fer.fit,,,,,,,",
  "Fer otra vez,,,@FER.FIT,,,,,,,", // duplica dentro del archivo
].join("\n");

describe("previewCoachCrmImport", () => {
  it("plans create / duplicate / invalid without writing", async () => {
    const r = await previewCoachCrmImport(CSV);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.preview).toMatchObject({ toCreate: 2, duplicates: 2, invalid: 1, unknownHeaders: [], errors: [] });
    expect(r.preview.rows.map((row) => [row.line, row.action])).toEqual([
      [2, "create"],
      [3, "duplicate"],
      [4, "invalid"],
      [5, "create"],
      [6, "duplicate"],
    ]);
    expect(r.preview.rows[1]).toMatchObject({ matchId: ANA, whatsapp: "+5493515555555" });
    expect(r.preview.rows[2].error).toMatch(/Clientes/);
    expect(r.preview.rows[4].matchId).not.toBe(ANA); // duplica a la línea 5, no a un lead previo
    expect(db.writes).toEqual([]);
  });

  it("reports a missing name column as an error", async () => {
    const r = await previewCoachCrmImport("city\nCórdoba");
    expect(r).toMatchObject({ ok: true, preview: { rows: [], errors: ["Falta la columna `name` (nombre)."] } });
  });
});

describe("commitCoachCrmImport", () => {
  it("skip: creates the new ones with their status and import activity, skips duplicates, counts invalids", async () => {
    const r = await commitCoachCrmImport({ csvText: CSV, duplicates: "skip" });
    expect(r).toEqual({ ok: true, result: { created: 2, updated: 0, skipped: 2, invalid: 1 } });
    const leads = Object.entries(db.all("coach_crm_leads"));
    expect(leads).toHaveLength(5);
    const dani = leads.find(([, d]) => d.name === "Dani Gómez");
    expect(dani?.[1]).toMatchObject({
      instagram: "dani.fit",
      email: "dani@example.com",
      clientsEstimate: 8,
      estimatedMonthlyUsd: 16,
      source: "instagram",
      status: "respondio",
      owner: "admin@example.com",
      notes: "quiere probar",
    });
    expect((dani?.[1].nextFollowUpAt as Date).toISOString()).toBe("2026-12-28T12:00:00.000Z");
    expect(activitiesOf(dani![0])).toEqual([expect.objectContaining({ type: "import", toStatus: "respondio" })]);
    // Ana no se tocó.
    expect(db.doc("coach_crm_leads", ANA)).toMatchObject({ clientsEstimate: 12, source: "instagram", notes: "" });
    expect(Object.values(db.all("admin_operations"))).toEqual([
      expect.objectContaining({ kind: "crm_import_csv", summary: { created: 2, updated: 0, skipped: 2, invalid: 1, duplicates: "skip" } }),
    ]);
  });

  it("update: fills the existing lead's empty fields, appends notes, never sets activo, and logs import", async () => {
    const r = await commitCoachCrmImport({ csvText: CSV, duplicates: "update" });
    expect(r).toEqual({ ok: true, result: { created: 2, updated: 2, skipped: 0, invalid: 1 } });
    const ana = db.doc("coach_crm_leads", ANA);
    expect(ana).toMatchObject({
      clientsEstimate: 12, // ya tenía: no se pisa
      estimatedMonthlyUsd: 22,
      source: "referido", // el CSV lo trae distinto
      status: "contactado", // el CSV no trae estado
      notes: "vista en un evento",
      updatedBy: "admin-1",
    });
    expect(lastActivity(ANA)).toMatchObject({ type: "import", note: expect.stringContaining("actualizado") });
  });

  it("returns the parse error as a failure instead of throwing", async () => {
    await expect(commitCoachCrmImport({ csvText: "", duplicates: "skip" })).resolves.toEqual({ ok: false, error: "El CSV está vacío." });
    expect(db.writes).toEqual([]);
  });
});

describe("exportCoachCrmCsv", () => {
  it("exports the filtered rows as CSV with a dated filename", async () => {
    const r = await exportCoachCrmCsv({ ...EMPTY_COACH_CRM_FILTERS, status: ["contactado"] }, TZ);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.count).toBe(1);
    expect(r.filename).toBe("corvo-crm-coaches-2026-12-20.csv");
    const lines = r.csv.replace(/^﻿/, "").trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0].startsWith("name,brand,city,country,instagram,whatsapp,email")).toBe(true);
    expect(lines[1]).toContain("Ana Pérez,Studio AP,Córdoba,,anaperez.fit,'+5493515555555,ana@example.com,,12,instagram,contactado,admin@example.com,2026-12-19,,");
    expect(db.writes).toEqual([]);
  });
});
