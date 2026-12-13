// coach-lead-intake.test.ts — lo que el formulario público del sitio (#585) escribe en
// el CRM, contra la FakeFirestore y el writer REAL (`coach-crm-writer.ts`, el mismo
// del alta del admin). Pinned: lead nuevo en `nuevo` / `formulario` / seguimiento
// mañana con la actividad «Llegó por el formulario del sitio» + mensaje y autor
// `public-form`; un coach que ya estaba NO se duplica ni se pisa — recibe una actividad.

jest.mock("firebase-admin/firestore", () =>
  jest.requireActual("@/lib/test-utils/fake-firestore-admin-b").fakeFieldValueModule,
);

import { toCoachCrmLeadInput } from "@/lib/gc-fitness/coach-lead-form";
import { intakeCoachLead } from "@/lib/gc-fitness/coach-lead-intake";
import { FakeFirestore, FV_SERVER_TIMESTAMP } from "@/lib/test-utils/fake-firestore-admin-b";

const NOW = new Date("2026-12-13T15:00:00.000Z"); // 12:00 en Buenos Aires

function input(form: Record<string, unknown>) {
  const r = toCoachCrmLeadInput({ locale: "es", ...form } as never, { owner: "crm@example.com", now: NOW });
  if (!r.ok) throw new Error(r.error);
  return r;
}

let db: FakeFirestore;
const asDb = () => db as unknown as FirebaseFirestore.Firestore;

beforeEach(() => {
  db = new FakeFirestore({
    coach_crm_leads: {
      "lead-ana": {
        name: "Ana Pérez",
        instagram: "anaperez.fit",
        email: "ana@example.com",
        whatsapp: null,
        source: "instagram",
        status: "demo",
        owner: "admin@example.com",
        nextFollowUpAt: new Date("2026-12-20T12:00:00.000Z"),
        notes: "nota fija",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    },
  });
});

it("creates a new lead: formulario / nuevo / follow-up tomorrow (noon UTC) + the form activity", async () => {
  const { input: lead, message } = input({ name: "Laura", instagram: "@laura.fit", clientsEstimate: 14, city: "Rosario", message: "Hola!" });
  const res = await intakeCoachLead(asDb(), { input: lead, message, locale: "es", fallbackOwner: "crm@example.com" });
  expect(res.duplicate).toBe(false);

  const doc = db.all("coach_crm_leads")[res.leadId] as Record<string, unknown>;
  expect(doc).toMatchObject({
    name: "Laura",
    instagram: "laura.fit",
    city: "Rosario",
    clientsEstimate: 14,
    estimatedMonthlyUsd: 24,
    source: "formulario",
    status: "nuevo",
    owner: "crm@example.com",
    createdBy: "public-form",
    updatedBy: "public-form",
    coachUid: null,
    lastContactAt: null,
    createdAt: FV_SERVER_TIMESTAMP,
  });
  expect((doc.nextFollowUpAt as Date).toISOString()).toBe("2026-12-14T12:00:00.000Z");

  const acts = Object.values(db.all(`coach_crm_leads/${res.leadId}/activities`));
  expect(acts).toEqual([
    expect.objectContaining({
      type: "created",
      toStatus: "nuevo",
      note: "Llegó por el formulario del sitio:\n\nHola!",
      createdBy: "public-form",
      createdByEmail: null,
    }),
  ]);
});

it("an English submission without a message says so in the activity", async () => {
  const { input: lead, message } = input({ name: "John", email: "john@example.com" });
  const res = await intakeCoachLead(asDb(), { input: lead, message, locale: "en", fallbackOwner: "" });
  const acts = Object.values(db.all(`coach_crm_leads/${res.leadId}/activities`)) as Array<Record<string, unknown>>;
  expect(acts[0].note).toBe("Llegó por el formulario del sitio (en inglés).");
});

it("a coach already in the CRM (same email) is not duplicated nor overwritten: it gets a note activity", async () => {
  const { input: lead, message } = input({ name: "Ana P", email: "ANA@example.com", message: "Sigo interesada" });
  const res = await intakeCoachLead(asDb(), { input: lead, message, locale: "es", fallbackOwner: "crm@example.com" });
  expect(res).toEqual({ leadId: "lead-ana", duplicate: true });

  expect(Object.keys(db.all("coach_crm_leads"))).toEqual(["lead-ana"]);
  const ana = db.all("coach_crm_leads")["lead-ana"] as Record<string, unknown>;
  expect(ana).toMatchObject({ name: "Ana Pérez", status: "demo", owner: "admin@example.com", source: "instagram", notes: "nota fija", updatedBy: "public-form" });
  expect((ana.nextFollowUpAt as Date).toISOString()).toBe("2026-12-20T12:00:00.000Z");

  const acts = Object.values(db.all("coach_crm_leads/lead-ana/activities"));
  expect(acts).toEqual([
    expect.objectContaining({ type: "note", note: "Volvió a escribir por el formulario del sitio:\n\nSigo interesada", createdBy: "public-form" }),
  ]);
});
