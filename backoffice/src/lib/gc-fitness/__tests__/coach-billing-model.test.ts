// coach-billing-model.test.ts — lo puro de la facturación de coaches (#586): meses de
// Buenos Aires (el cierre del 1.º a la madrugada), el decode tolerante del doc que
// escribe la function de gc-fitness, el zod del cambio de estado, los totales del pie
// y el CSV.

import {
  addMonths,
  billingDocId,
  billingMonthOf,
  billingTotals,
  buildCoachBillingCsv,
  canRecomputeMonth,
  classifyBillingCallableError,
  coachBillingCallableUrl,
  coachBillingCsvFilename,
  decodeCoachBillingRow,
  isBillingDocId,
  isBillingMonth,
  monthLabel,
  parseBillingMonthParam,
  previousMonth,
  setCoachBillingStatusSchema,
  sortBillingRows,
  type CoachBillingListRow,
} from "@/lib/gc-fitness/coach-billing-model";

describe("months (Buenos Aires civil, like the function)", () => {
  it("validates YYYY-MM", () => {
    expect(isBillingMonth("2026-12")).toBe(true);
    expect(isBillingMonth("2026-13")).toBe(false);
    expect(isBillingMonth("2026-1")).toBe(false);
    expect(isBillingMonth(202612)).toBe(false);
  });

  it("adds months across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-05", -13)).toBe("2025-04");
  });

  it("uses UTC-3: 1st 02:59 UTC is still the previous month in Buenos Aires", () => {
    expect(billingMonthOf(new Date("2027-01-01T02:59:00Z"))).toBe("2026-12");
    expect(billingMonthOf(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01");
  });

  it("previousMonth() is the last CLOSED month; with a month, the one before", () => {
    expect(previousMonth(new Date("2026-12-13T15:00:00Z"))).toBe("2026-11");
    expect(previousMonth(new Date("2027-01-01T02:00:00Z"))).toBe("2026-11"); // aún diciembre en BA
    expect(previousMonth("2027-01")).toBe("2026-12");
  });

  it("monthLabel formats in the screen's language", () => {
    expect(monthLabel("2026-12", "es")).toMatch(/diciembre/i);
    expect(monthLabel("2026-12", "es")).toMatch(/2026/);
    expect(monthLabel("2026-12", "en")).toBe("December 2026");
    expect(monthLabel("bad", "en")).toBe("bad");
  });

  it("parseBillingMonthParam defaults to the last closed month and refuses future months", () => {
    const now = new Date("2026-12-13T15:00:00Z");
    expect(parseBillingMonthParam(undefined, now)).toBe("2026-11");
    expect(parseBillingMonthParam("2026-10", now)).toBe("2026-10");
    expect(parseBillingMonthParam(["2026-09"], now)).toBe("2026-09");
    expect(parseBillingMonthParam("2026-12", now)).toBe("2026-12"); // en curso: permitido
    expect(parseBillingMonthParam("2027-01", now)).toBe("2026-11"); // futuro
    expect(parseBillingMonthParam("nope", now)).toBe("2026-11");
  });

  it("canRecomputeMonth mirrors the callable (current month ok, future not)", () => {
    const now = new Date("2026-12-13T15:00:00Z");
    expect(canRecomputeMonth("2026-12", now)).toBe(true);
    expect(canRecomputeMonth("2026-01", now)).toBe(true);
    expect(canRecomputeMonth("2027-01", now)).toBe(false);
    expect(canRecomputeMonth("x", now)).toBe(false);
  });

  it("doc ids are {coachId}_{YYYY-MM}", () => {
    expect(billingDocId("uid-1", "2026-11")).toBe("uid-1_2026-11");
    expect(isBillingDocId("uid-1_2026-11")).toBe(true);
    expect(isBillingDocId("uid_with_underscores_2026-11")).toBe(true);
    expect(isBillingDocId("uid-1")).toBe(false);
    expect(isBillingDocId("a/b_2026-11")).toBe(false);
    expect(isBillingDocId("uid-1_2026-13")).toBe(false);
  });

  it("builds the callable URL in us-central1", () => {
    expect(coachBillingCallableUrl("gcfitness-3476b")).toBe(
      "https://us-central1-gcfitness-3476b.cloudfunctions.net/computeCoachBilling",
    );
  });
});

describe("decodeCoachBillingRow", () => {
  const ts = (iso: string) => ({ toDate: () => new Date(iso) });

  it("decodes the exact shape the function writes", () => {
    const row = decodeCoachBillingRow("coach-a_2026-11", {
      coachId: "coach-a",
      month: "2026-11",
      activeClients: 12,
      activeClientIds: ["c1", "c2"],
      amountUsd: 9,
      freeClients: 3,
      paidClients: 9,
      computedAt: ts("2026-12-01T09:00:00.000Z"),
      status: "cobrado",
      paidAt: ts("2026-12-05T12:00:00.000Z"),
      note: "transferencia",
    });
    expect(row).toEqual({
      id: "coach-a_2026-11",
      coachId: "coach-a",
      month: "2026-11",
      activeClients: 12,
      activeClientIds: ["c1", "c2"],
      amountUsd: 9,
      freeClients: 3,
      paidClients: 9,
      computedAtISO: "2026-12-01T09:00:00.000Z",
      status: "cobrado",
      paidAtISO: "2026-12-05T12:00:00.000Z",
      note: "transferencia",
      updatedBy: null,
    });
  });

  it("fills gaps with the pricing rule and the id; unknown status → pendiente", () => {
    const row = decodeCoachBillingRow("coach-b_2026-11", {
      activeClientIds: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"],
      status: "raro",
      note: "   ",
      paidAt: null,
    });
    expect(row).toMatchObject({
      coachId: "coach-b",
      month: "2026-11",
      activeClients: 11,
      amountUsd: 8,
      freeClients: null,
      paidClients: null,
      status: "pendiente",
      note: null,
      paidAtISO: null,
      computedAtISO: null,
    });
  });

  it("ignores the legacy tier split of a pre-v2 doc: free/paid stay null (the table shows «—»)", () => {
    const row = decodeCoachBillingRow("coach-c_2026-10", {
      activeClients: 12,
      amountUsd: 22,
      tier1Clients: 10,
      tier2Clients: 2,
    });
    // El importe guardado manda (es lo que se facturó); el reparto viejo no se traduce.
    expect(row).toMatchObject({ activeClients: 12, amountUsd: 22, freeClients: null, paidClients: null });
    expect(row).not.toHaveProperty("tier1Clients");
  });

  it("returns null when coach/month can't be known", () => {
    expect(decodeCoachBillingRow("random", {})).toBeNull();
  });
});

describe("setCoachBillingStatusSchema", () => {
  it("accepts the three statuses, optional note", () => {
    expect(setCoachBillingStatusSchema.parse({ id: "c_2026-11", status: "cobrado" })).toEqual({ id: "c_2026-11", status: "cobrado" });
    expect(setCoachBillingStatusSchema.parse({ id: "c_2026-11", status: "exento", note: "" }).note).toBe("");
  });

  it("rejects bad ids, statuses and long notes", () => {
    expect(setCoachBillingStatusSchema.safeParse({ id: "c", status: "cobrado" }).success).toBe(false);
    expect(setCoachBillingStatusSchema.safeParse({ id: "c_2026-11", status: "pagado" }).success).toBe(false);
    expect(setCoachBillingStatusSchema.safeParse({ id: "c_2026-11", status: "cobrado", note: "x".repeat(501) }).success).toBe(false);
  });
});

describe("classifyBillingCallableError", () => {
  it.each([
    ["PERMISSION_DENIED", "forbidden"],
    ["UNAUTHENTICATED", "forbidden"],
    ["permission-denied", "forbidden"],
    ["INVALID_ARGUMENT", "invalid_month"],
    ["UNAVAILABLE", "unavailable"],
    ["DEADLINE_EXCEEDED", "unavailable"],
    ["NOT_FOUND", "unavailable"],
    ["INTERNAL", "generic"],
    [undefined, "generic"],
  ])("%s → %s", (status, kind) => {
    expect(classifyBillingCallableError(status)).toBe(kind);
  });
});

const listRow = (over: Partial<CoachBillingListRow>): CoachBillingListRow => ({
  id: "c_2026-11",
  coachId: "c",
  month: "2026-11",
  activeClients: 0,
  activeClientIds: [],
  amountUsd: 0,
  freeClients: 0,
  paidClients: 0,
  computedAtISO: null,
  status: "pendiente",
  paidAtISO: null,
  note: null,
  updatedBy: null,
  coachName: "",
  coachEmail: "",
  ...over,
});

describe("billingTotals", () => {
  it("sums MRR across statuses and splits cobrado / pendiente / exento", () => {
    const totals = billingTotals([
      listRow({ activeClients: 12, amountUsd: 22, status: "cobrado" }),
      listRow({ activeClients: 3, amountUsd: 6, status: "pendiente" }),
      listRow({ activeClients: 5, amountUsd: 10, status: "exento" }),
      listRow({ activeClients: 0, amountUsd: 0, status: "pendiente" }), // bajó a 0
    ]);
    expect(totals).toEqual({
      coaches: 3,
      activeClients: 20,
      mrrUsd: 38,
      cobradoUsd: 22,
      pendienteUsd: 6,
      exentoUsd: 10,
      cobrados: 1,
      pendientes: 1,
      exentos: 1,
    });
  });

  it("is all zeros for an empty month", () => {
    expect(billingTotals([]).mrrUsd).toBe(0);
  });
});

describe("sortBillingRows", () => {
  it("orders by amount desc, then by name", () => {
    const rows = sortBillingRows([
      listRow({ coachId: "b", coachName: "Bruno", amountUsd: 6 }),
      listRow({ coachId: "a", coachName: "Ana", amountUsd: 6 }),
      listRow({ coachId: "z", coachName: "Zoe", amountUsd: 22 }),
    ]);
    expect(rows.map((r) => r.coachId)).toEqual(["z", "a", "b"]);
  });
});

describe("buildCoachBillingCsv", () => {
  it("writes BOM + header + one CRLF line per row, escaping commas, quotes and formulas", () => {
    const csv = buildCoachBillingCsv([
      listRow({
        coachId: "coach-a",
        coachName: "Ana, Studio",
        coachEmail: "ana@example.com",
        activeClients: 12,
        freeClients: 3,
        paidClients: 9,
        amountUsd: 9,
        status: "cobrado",
        paidAtISO: "2026-12-05T12:00:00.000Z",
        note: '=HYPERLINK("x")',
        computedAtISO: "2026-12-01T09:00:00.000Z",
      }),
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe(
      "month,coach_id,coach_name,coach_email,active_clients,free_clients,paid_clients,amount_usd,status,paid_at,note,computed_at",
    );
    expect(lines[1]).toBe(
      '2026-11,coach-a,"Ana, Studio",ana@example.com,12,3,9,9,cobrado,2026-12-05T12:00:00.000Z,"\'=HYPERLINK(""x"")",2026-12-01T09:00:00.000Z',
    );
    expect(lines[2]).toBe("");
  });

  it("names the file by month", () => {
    expect(coachBillingCsvFilename("2026-11")).toBe("corvo-facturacion-coaches-2026-11.csv");
  });
});
