// __tests__/crm-form-actions.test.ts — los wrappers FormData → acción del CRM (#584).
// Pinned por wrapper: qué campo del form cae en qué argumento, el revalidate de la
// lista + la ficha + el home, el redirect con su `op`, y que un rechazo de la lib
// vuelve como `{ ok: false, error }` (#498) sin revalidar ni redirigir.

const mockRevalidatePath = jest.fn();
jest.mock("next/cache", () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));
const mockRedirect = jest.fn();
jest.mock("next/navigation", () => ({ redirect: (url: string) => mockRedirect(url) }));

const mockLib = {
  createCoachCrmLead: jest.fn(async (_i: unknown) => ({ ok: true, id: "lead-1" })),
  updateCoachCrmLead: jest.fn(async (_id: string, _i: unknown) => ({ ok: true })),
  setCoachCrmLeadStatus: jest.fn(async (_i: unknown) => ({ ok: true, status: "demo" })),
  addCoachCrmNote: jest.fn(async (_i: unknown) => ({ ok: true })),
  logCoachCrmContact: jest.fn(async (_i: unknown) => ({ ok: true, status: "contactado" })),
  setCoachCrmFollowUp: jest.fn(async (_i: unknown) => ({ ok: true })),
  convertCoachCrmLeadToCoach: jest.fn(async (_i: unknown) => ({ ok: true, email: "a@b.co", coachUid: null })),
};
jest.mock("@/lib/gc-fitness/coach-crm-actions", () => ({
  createCoachCrmLead: (i: unknown) => mockLib.createCoachCrmLead(i),
  updateCoachCrmLead: (id: string, i: unknown) => mockLib.updateCoachCrmLead(id, i),
  setCoachCrmLeadStatus: (i: unknown) => mockLib.setCoachCrmLeadStatus(i),
  addCoachCrmNote: (i: unknown) => mockLib.addCoachCrmNote(i),
  logCoachCrmContact: (i: unknown) => mockLib.logCoachCrmContact(i),
  setCoachCrmFollowUp: (i: unknown) => mockLib.setCoachCrmFollowUp(i),
  convertCoachCrmLeadToCoach: (i: unknown) => mockLib.convertCoachCrmLeadToCoach(i),
}));

import * as actions from "@/app/gc-fitness/admin/crm/actions";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const ROUTE = "/gc-fitness/admin/crm";
const LEAD_PATHS = [ROUTE, `${ROUTE}/lead-1`, "/gc-fitness/admin"];

beforeEach(() => jest.clearAllMocks());

function expectNav(redirectTo: string) {
  expect(mockRevalidatePath.mock.calls.map((c) => c[0])).toEqual(LEAD_PATHS);
  expect(mockRedirect).toHaveBeenCalledWith(redirectTo);
}

describe("createLeadAction", () => {
  it("maps every field, defaults source, redirects to the new lead", async () => {
    await actions.createLeadAction(form({ name: "Ana", instagram: "@ana", clientsEstimate: "12", notes: "n" }));
    expect(mockLib.createCoachCrmLead).toHaveBeenCalledWith({
      name: "Ana",
      brand: "",
      city: "",
      country: "",
      instagram: "@ana",
      whatsapp: "",
      email: "",
      website: "",
      clientsEstimate: "12",
      source: "otro",
      owner: "",
      notes: "n",
      nextFollowUpOn: "",
    });
    expectNav(`${ROUTE}/lead-1?op=crm_create&ok=1`);
  });

  it("returns the lib failure without navigating", async () => {
    mockLib.createCoachCrmLead.mockRejectedValueOnce(new Error("Ya existe un lead con ese Instagram."));
    await expect(actions.createLeadAction(form({ name: "Ana" }))).resolves.toEqual({ ok: false, error: "Ya existe un lead con ese Instagram." });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

describe("the per-lead wrappers", () => {
  it("updateLeadAction passes id + fields", async () => {
    await actions.updateLeadAction(form({ id: "lead-1", name: "Ana", source: "evento" }));
    expect(mockLib.updateCoachCrmLead).toHaveBeenCalledWith("lead-1", expect.objectContaining({ name: "Ana", source: "evento" }));
    expectNav(`${ROUTE}/lead-1?op=crm_update&ok=1`);
  });

  it("setStatusAction passes id + status (+ optional note)", async () => {
    await actions.setStatusAction(form({ id: "lead-1", status: "demo" }));
    expect(mockLib.setCoachCrmLeadStatus).toHaveBeenCalledWith({ id: "lead-1", status: "demo", note: undefined });
    expectNav(`${ROUTE}/lead-1?op=crm_status_demo&ok=1`);
  });

  it("addNoteAction passes the note", async () => {
    await actions.addNoteAction(form({ id: "lead-1", note: "hola" }));
    expect(mockLib.addCoachCrmNote).toHaveBeenCalledWith({ id: "lead-1", note: "hola" });
    expectNav(`${ROUTE}/lead-1?op=crm_note&ok=1`);
  });

  it("logContactAction passes the channel", async () => {
    await actions.logContactAction(form({ id: "lead-1", channel: "whatsapp" }));
    expect(mockLib.logCoachCrmContact).toHaveBeenCalledWith({ id: "lead-1", channel: "whatsapp", note: undefined });
    expectNav(`${ROUTE}/lead-1?op=crm_contact_whatsapp&ok=1`);
  });

  it("setFollowUpAction passes the date, and an empty one when clearing", async () => {
    await actions.setFollowUpAction(form({ id: "lead-1", nextFollowUpOn: "2026-12-30" }));
    expect(mockLib.setCoachCrmFollowUp).toHaveBeenCalledWith({ id: "lead-1", nextFollowUpOn: "2026-12-30" });
    await actions.setFollowUpAction(form({ id: "lead-1", nextFollowUpOn: "2026-12-30", clear: "1" }));
    expect(mockLib.setCoachCrmFollowUp).toHaveBeenLastCalledWith({ id: "lead-1", nextFollowUpOn: "" });
  });

  it("convertToCoachAction passes the id and returns a failure as a value", async () => {
    await actions.convertToCoachAction(form({ id: "lead-1" }));
    expect(mockLib.convertCoachCrmLeadToCoach).toHaveBeenCalledWith({ id: "lead-1" });
    expectNav(`${ROUTE}/lead-1?op=crm_convert&ok=1`);

    jest.clearAllMocks();
    mockLib.convertCoachCrmLeadToCoach.mockRejectedValueOnce(new Error("El lead necesita un email para convertirse en coach."));
    await expect(actions.convertToCoachAction(form({ id: "lead-1" }))).resolves.toEqual({
      ok: false,
      error: "El lead necesita un email para convertirse en coach.",
    });
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

describe("logContactInlineAction (the «Contactar» dialog)", () => {
  it("logs the channel, revalidates and returns the new status WITHOUT redirecting", async () => {
    await expect(actions.logContactInlineAction(form({ id: "lead-1", channel: "instagram" }))).resolves.toEqual({
      ok: true,
      status: "contactado",
    });
    expect(mockLib.logCoachCrmContact).toHaveBeenCalledWith({ id: "lead-1", channel: "instagram", note: undefined });
    expect(mockRevalidatePath.mock.calls.map((c) => c[0])).toEqual(LEAD_PATHS);
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("returns the lib failure without revalidating", async () => {
    mockLib.logCoachCrmContact.mockRejectedValueOnce(new Error("Lead no encontrado."));
    await expect(actions.logContactInlineAction(form({ id: "lead-1", channel: "email" }))).resolves.toEqual({
      ok: false,
      error: "Lead no encontrado.",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
