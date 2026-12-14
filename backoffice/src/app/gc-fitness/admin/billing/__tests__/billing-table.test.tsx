/**
 * @jest-environment jsdom
 */

// billing-table.test.tsx — la tabla de `/gc-fitness/admin/billing` (#586) con RTL.
// Pinned: una fila por coach con el desglose gratis/pagos y el importe, el badge de
// estado, los verbos que ofrece cada estado (con la nota precargada), el link a los
// clientes del coach, el resaltado de `?coach=`, el pie de totales (MRR, cobrado,
// pendiente, exento, clientes activos), el estado vacío con el cron del 1.º +
// «Calcular ahora», y el botón de recálculo (llama a la acción, avisa y refresca).

import "@testing-library/jest-dom";

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh, push: jest.fn() }) }));

const mockToastSuccess = jest.fn();
jest.mock("sonner", () => ({ toast: { success: (m: string) => mockToastSuccess(m), error: jest.fn() } }));

const mockRecompute = jest.fn();
const mockExport = jest.fn();
jest.mock("@/lib/gc-fitness/coach-billing-actions", () => ({
  recomputeBillingMonth: (m: string) => mockRecompute(m),
  exportBillingCsv: (m: string) => mockExport(m),
}));

const mockSetStatusAction = jest.fn(async (_fd: FormData) => ({ ok: true }));
jest.mock("@/app/gc-fitness/admin/billing/actions", () => ({
  setBillingStatusAction: (fd: FormData) => mockSetStatusAction(fd),
}));

import { BillingTable } from "@/app/gc-fitness/admin/billing/_components/BillingTable";
import { RecomputeButton } from "@/app/gc-fitness/admin/billing/_components/RecomputeButton";
import { billingTotals, type CoachBillingListRow } from "@/lib/gc-fitness/coach-billing-model";

const TZ = "America/Argentina/Buenos_Aires";

const row = (over: Partial<CoachBillingListRow>): CoachBillingListRow => ({
  id: "c_2026-11",
  coachId: "c",
  month: "2026-11",
  activeClients: 0,
  activeClientIds: [],
  amountUsd: 0,
  freeClients: 0,
  paidClients: 0,
  computedAtISO: "2026-12-01T09:00:00.000Z",
  status: "pendiente",
  paidAtISO: null,
  note: null,
  updatedBy: null,
  coachName: "",
  coachEmail: "",
  ...over,
});

const ROWS: CoachBillingListRow[] = [
  row({ id: "coach-a_2026-11", coachId: "coach-a", coachName: "Ana Pérez", coachEmail: "ana@example.com", activeClients: 12, freeClients: 3, paidClients: 9, amountUsd: 9, status: "pendiente", note: "le escribí" }),
  row({ id: "coach-c_2026-11", coachId: "coach-c", activeClients: 5, freeClients: 3, paidClients: 2, amountUsd: 2, status: "exento" }),
  row({ id: "coach-b_2026-11", coachId: "coach-b", coachEmail: "bruno@example.com", activeClients: 8, freeClients: 3, paidClients: 5, amountUsd: 5, status: "cobrado", paidAtISO: "2026-12-05T15:00:00.000Z" }),
];

function renderTable(rows = ROWS, extra: Partial<React.ComponentProps<typeof BillingTable>> = {}) {
  return render(
    <BillingTable
      month="2026-11"
      monthName="November 2026"
      rows={rows}
      totals={billingTotals(rows)}
      timeZone={TZ}
      canRecompute
      {...extra}
    />,
  );
}

beforeEach(() => jest.clearAllMocks());

describe("BillingTable — rows", () => {
  it("renders one row per coach with identity, free/paid breakdown, amount and status", () => {
    renderTable();
    const a = screen.getByTestId("billing-row-coach-a");
    expect(within(a).getByText("Ana Pérez")).toBeInTheDocument();
    expect(within(a).getByText("ana@example.com")).toBeInTheDocument();
    expect(within(a).getByText("12")).toBeInTheDocument();
    expect(within(a).getByText("3 free + 9 × USD 1")).toBeInTheDocument();
    expect(within(a).getByText("USD 9")).toBeInTheDocument();
    expect(within(a).getByTestId("billing-status-pendiente")).toHaveTextContent("Pending");

    // Sin /users: cae al email y, sin email, al rótulo genérico.
    expect(within(screen.getByTestId("billing-row-coach-b")).getByText("bruno@example.com")).toBeInTheDocument();
    expect(within(screen.getByTestId("billing-row-coach-c")).getByText("Coach without a profile")).toBeInTheDocument();
  });

  it("a pre-v2 doc without freeClients/paidClients shows «—» instead of a split", () => {
    renderTable([row({ id: "old_2026-10", coachId: "old", activeClients: 12, amountUsd: 22, freeClients: null, paidClients: null })]);
    const r = within(screen.getByTestId("billing-row-old"));
    expect(r.getByText("—")).toBeInTheDocument();
    expect(r.queryByText(/free \+/)).toBeNull();
  });

  it("links each row to the coach's clients page and anchors it by coach", () => {
    renderTable();
    expect(screen.getByTestId("billing-coach-link-coach-a")).toHaveAttribute("href", "/gc-fitness/admin/coaches/coach-a");
    expect(screen.getByTestId("billing-row-coach-a")).toHaveAttribute("id", "coach-coach-a");
  });

  it("offers «Mark collected» + «Exempt» on pending rows and «Back to pending» otherwise, with the note prefilled", () => {
    renderTable();
    const a = within(screen.getByTestId("billing-row-coach-a"));
    expect(a.getByRole("button", { name: "Mark collected" })).toHaveAttribute("value", "cobrado");
    expect(a.getByRole("button", { name: "Exempt" })).toHaveAttribute("value", "exento");
    expect(a.queryByRole("button", { name: "Back to pending" })).toBeNull();
    expect(a.getByLabelText("Note")).toHaveValue("le escribí");

    const b = within(screen.getByTestId("billing-row-coach-b"));
    expect(b.getByRole("button", { name: "Back to pending" })).toHaveAttribute("value", "pendiente");
    expect(b.queryByRole("button", { name: "Mark collected" })).toBeNull();
    expect(b.getByText("Collected on 2026-12-05")).toBeInTheDocument();

    const c = within(screen.getByTestId("billing-row-coach-c"));
    expect(c.getByTestId("billing-status-exento")).toHaveTextContent("Exempt");
    expect(c.getByRole("button", { name: "Back to pending" })).toBeInTheDocument();
  });

  it("submits id, month, status and note to the server action", async () => {
    renderTable();
    const a = within(screen.getByTestId("billing-row-coach-a"));
    fireEvent.change(a.getByLabelText("Note"), { target: { value: "transferencia" } });
    await act(async () => {
      fireEvent.click(a.getByRole("button", { name: "Mark collected" }));
    });
    await waitFor(() => expect(mockSetStatusAction).toHaveBeenCalledTimes(1));
    const fd = mockSetStatusAction.mock.calls[0][0];
    expect(fd.get("id")).toBe("coach-a_2026-11");
    expect(fd.get("month")).toBe("2026-11");
    expect(fd.get("status")).toBe("cobrado");
    expect(fd.get("note")).toBe("transferencia");
  });

  it("highlights the row from ?coach=", () => {
    renderTable(ROWS, { highlightCoach: "coach-b" });
    expect(screen.getByTestId("billing-row-coach-b").className).toMatch(/ring-primary/);
    expect(screen.getByTestId("billing-row-coach-a").className).not.toMatch(/ring-primary/);
  });
});

describe("BillingTable — totals footer", () => {
  it("shows MRR, collected vs pending, exempt and total active clients", () => {
    renderTable();
    const footer = within(screen.getByTestId("billing-totals"));
    expect(footer.getByText("3 coaches with active clients")).toBeInTheDocument();
    expect(screen.getByTestId("billing-total-mrr")).toHaveTextContent("USD 16");
    expect(screen.getByTestId("billing-total-clients")).toHaveTextContent("25");
    expect(screen.getByTestId("billing-total-cobrado")).toHaveTextContent("Collected: USD 5");
    expect(screen.getByTestId("billing-total-pendiente")).toHaveTextContent("Pending: USD 9");
    expect(screen.getByTestId("billing-total-exento")).toHaveTextContent("Exempt: USD 2");
  });

  it("hides the exempt line when nothing is exempt", () => {
    renderTable([ROWS[0]]);
    expect(screen.queryByTestId("billing-total-exento")).toBeNull();
    expect(screen.getByTestId("billing-total-mrr")).toHaveTextContent("USD 9");
  });
});

describe("BillingTable — empty month", () => {
  it("explains the cron on the 1st at 06:00 Buenos Aires and offers «Compute now»", () => {
    renderTable([]);
    const empty = screen.getByTestId("billing-empty");
    expect(within(empty).getByText("November 2026 has not been computed yet")).toBeInTheDocument();
    expect(empty).toHaveTextContent(/1st of each month at 06:00 \(Buenos Aires time\)/);
    expect(within(empty).getByTestId("billing-recompute-now")).toHaveTextContent("Compute now");
    expect(screen.queryByTestId("billing-totals")).toBeNull();
  });

  it("does not offer to compute a month it can't compute", () => {
    renderTable([], { canRecompute: false });
    expect(screen.queryByTestId("billing-recompute-now")).toBeNull();
  });
});

describe("RecomputeButton", () => {
  it("«Compute now» calls the action, toasts the totals and refreshes", async () => {
    mockRecompute.mockResolvedValueOnce({ ok: true, month: "2026-11", totals: { coaches: 3, activeClients: 20, amountUsd: 38 } });
    render(<RecomputeButton month="2026-11" monthName="November 2026" variant="now" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("billing-recompute-now"));
    });
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockRecompute).toHaveBeenCalledWith("2026-11");
    expect(mockToastSuccess).toHaveBeenCalledWith("November 2026 computed: 3 coaches, 20 active clients, USD 38.");
  });

  it("«Recompute month» asks first and does nothing when cancelled", async () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValueOnce(false);
    render(<RecomputeButton month="2026-11" monthName="November 2026" variant="recompute" />);
    fireEvent.click(screen.getByTestId("billing-recompute-recompute"));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Recompute November 2026?"));
    expect(mockRecompute).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("shows the translated reason when the function fails", async () => {
    mockRecompute.mockResolvedValueOnce({ ok: false, error: "unavailable" });
    render(<RecomputeButton month="2026-11" monthName="November 2026" variant="now" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("billing-recompute-now"));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("The billing function didn't respond. Try again in a while.");
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
