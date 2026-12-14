// billing-form-actions.test.ts — los wrappers FormData → setBillingStatus (#586) y
// → setCoachMaxClients (#650).
// Pinned: qué campo cae en qué argumento (nota ausente = no tocar, vacía = borrar),
// el revalidate de la página + el home, el redirect al mismo mes con la fila
// resaltada, y que un rechazo vuelve como `{ ok: false, error }` sin navegar (#498).

const mockRevalidatePath = jest.fn();
jest.mock("next/cache", () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));
const mockRedirect = jest.fn();
jest.mock("next/navigation", () => ({ redirect: (url: string) => mockRedirect(url) }));

const mockSetBillingStatus = jest.fn(async (_id: string, status: string, _note?: string) => ({ ok: true, status }));
jest.mock("@/lib/gc-fitness/coach-billing-actions", () => ({
  setBillingStatus: (id: string, status: string, note?: string) => mockSetBillingStatus(id, status, note),
}));

const mockSetCoachMaxClients = jest.fn(async (input: { coachId: string; maxClients: number; note?: string }) => ({
  ok: true,
  coachId: input.coachId,
  maxClients: input.maxClients,
}));
jest.mock("@/lib/gc-fitness/coach-plans-actions", () => ({
  setCoachMaxClients: (input: { coachId: string; maxClients: number; note?: string }) => mockSetCoachMaxClients(input),
}));

import { setBillingStatusAction, setCoachMaxClientsAction } from "@/app/gc-fitness/admin/billing/actions";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

beforeEach(() => jest.clearAllMocks());

describe("setBillingStatusAction", () => {
  it("passes id/status/note, revalidates and redirects back to the month with the row highlighted", async () => {
    await setBillingStatusAction(form({ id: "coach_with_underscore_2026-11", status: "cobrado", month: "2026-11", note: "MP" }));
    expect(mockSetBillingStatus).toHaveBeenCalledWith("coach_with_underscore_2026-11", "cobrado", "MP");
    expect(mockRevalidatePath.mock.calls.map((c) => c[0])).toEqual(["/gc-fitness/admin/billing", "/gc-fitness/admin"]);
    expect(mockRedirect).toHaveBeenCalledWith(
      "/gc-fitness/admin/billing?month=2026-11&coach=coach_with_underscore&op=billing_cobrado&ok=1",
    );
  });

  it("an empty note is sent as '' (clear); a missing one as undefined (keep)", async () => {
    await setBillingStatusAction(form({ id: "c_2026-11", status: "exento", month: "2026-11", note: "" }));
    expect(mockSetBillingStatus).toHaveBeenLastCalledWith("c_2026-11", "exento", "");
    await setBillingStatusAction(form({ id: "c_2026-11", status: "pendiente", month: "2026-11" }));
    expect(mockSetBillingStatus).toHaveBeenLastCalledWith("c_2026-11", "pendiente", undefined);
  });

  it("returns the lib's error without revalidating or redirecting", async () => {
    mockSetBillingStatus.mockRejectedValueOnce(new Error("Esa fila de facturación no existe (¿el mes no se calculó?)."));
    await expect(setBillingStatusAction(form({ id: "x_2026-11", status: "cobrado", month: "2026-11" }))).resolves.toEqual({
      ok: false,
      error: "Esa fila de facturación no existe (¿el mes no se calculó?).",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

describe("setCoachMaxClientsAction (#650)", () => {
  it("parses the number, passes the note, revalidates and redirects to the coaches tab with the row", async () => {
    await setCoachMaxClientsAction(form({ coachId: "coach-a", maxClients: " 100 ", note: "pagó" }));
    expect(mockSetCoachMaxClients).toHaveBeenCalledWith({ coachId: "coach-a", maxClients: 100, note: "pagó" });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/gc-fitness/admin/billing");
    expect(mockRedirect).toHaveBeenCalledWith(
      "/gc-fitness/admin/billing?tab=coaches&coach=coach-a&op=coach_plan&ok=1#plan-coach-a",
    );
  });

  it("an empty number becomes NaN (the lib rejects it); a missing note is not sent", async () => {
    await setCoachMaxClientsAction(form({ coachId: "coach-a", maxClients: "" }));
    const arg = mockSetCoachMaxClients.mock.calls[0][0];
    expect(Number.isNaN(arg.maxClients)).toBe(true);
    expect(arg).not.toHaveProperty("note");
  });

  it("returns the lib's error without revalidating or redirecting", async () => {
    mockSetCoachMaxClients.mockRejectedValueOnce(new Error("El cupo no puede ser negativo."));
    await expect(setCoachMaxClientsAction(form({ coachId: "coach-a", maxClients: "-1" }))).resolves.toEqual({
      ok: false,
      error: "El cupo no puede ser negativo.",
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
