// coach-plans-model.test.ts — el cupo de clientes por coach (#650), puro.
// Pinned: sin plan = 3 (los gratis de precios v2), el conteo vinculados + pendientes
// (un mirror de alguien que ya tiene cuenta no suma dos veces), el tope, el zod del
// editor y el link al formulario de precios en las dos lenguas.

import { FREE_CLIENTS_PER_COACH } from "../coach-pricing";
import {
  coachCapContactUrl,
  coachClientUsage,
  countClientsByCoach,
  countClientsForCoach,
  decodeCoachPlan,
  DEFAULT_COACH_MAX_CLIENTS,
  effectiveMaxClients,
  isCoachPlanId,
  setCoachMaxClientsSchema,
  sortCoachPlanRows,
  type CoachPlanRow,
} from "../coach-plans-model";

describe("effectiveMaxClients", () => {
  it("no doc = 3, the free clients of the v2 pricing", () => {
    expect(DEFAULT_COACH_MAX_CLIENTS).toBe(3);
    expect(DEFAULT_COACH_MAX_CLIENTS).toBe(FREE_CLIENTS_PER_COACH);
    expect(effectiveMaxClients(null)).toBe(3);
    expect(effectiveMaxClients(undefined)).toBe(3);
  });

  it("uses the plan's maxClients, including 0", () => {
    expect(effectiveMaxClients({ maxClients: 100 })).toBe(100);
    expect(effectiveMaxClients({ maxClients: 0 })).toBe(0);
  });

  it("a broken maxClients falls back to the default", () => {
    for (const bad of [-1, 2.5, "10", Number.NaN, null, 1_000_000]) {
      expect(effectiveMaxClients({ maxClients: bad })).toBe(3);
    }
  });
});

describe("decodeCoachPlan", () => {
  it("decodes the doc the admin writes", () => {
    expect(
      decodeCoachPlan("coach-a", {
        maxClients: 100,
        updatedAt: { toDate: () => new Date("2026-12-13T12:00:00.000Z") },
        updatedBy: "admin-1",
        note: "  pagó diciembre ",
      }),
    ).toEqual({
      coachId: "coach-a",
      maxClients: 100,
      updatedAtISO: "2026-12-13T12:00:00.000Z",
      updatedBy: "admin-1",
      note: "pagó diciembre",
    });
  });

  it("no doc or an invalid maxClients is «no plan»", () => {
    expect(decodeCoachPlan("c", null)).toBeNull();
    expect(decodeCoachPlan("c", { maxClients: "100" })).toBeNull();
    expect(decodeCoachPlan("c", { maxClients: 5 })).toMatchObject({ maxClients: 5, updatedBy: null, note: null, updatedAtISO: null });
  });
});

describe("coachClientUsage", () => {
  it("used = linked + pending; at cap when used ≥ max", () => {
    expect(coachClientUsage({ linked: 2, pending: 0, max: 3 })).toEqual({
      linked: 2,
      pending: 0,
      used: 2,
      max: 3,
      remaining: 1,
      atCap: false,
    });
    expect(coachClientUsage({ linked: 2, pending: 1, max: 3 })).toMatchObject({ used: 3, remaining: 0, atCap: true });
  });

  it("over the cap (the admin lowered it) never goes negative and stays at cap", () => {
    expect(coachClientUsage({ linked: 12, pending: 0, max: 3 })).toMatchObject({ used: 12, remaining: 0, atCap: true });
  });

  it("a cap of 0 blocks everything", () => {
    expect(coachClientUsage({ linked: 0, pending: 0, max: 0 }).atCap).toBe(true);
  });
});

describe("countClientsByCoach", () => {
  const users = [
    { id: "u1", coachId: "coach-a", role: "client", email: "Uno@Example.com" },
    { id: "u2", coachId: "coach-a", role: "client", email: "dos@example.com" },
    { id: "u3", coachId: "coach-a", role: "client", email: "tres@example.com", deleted: true },
    { id: "u4", coachId: "coach-a", role: "client", email: "cuatro@example.com", disabled: true },
    { id: "u5", coachId: "coach-a", role: "trainer", email: "otro-coach@example.com" },
    { id: "coach-a", coachId: "coach-a", role: "client", email: "admin@example.com" }, // coach de sí mismo
    { id: "u6", coachId: "coach-b", role: "client", email: "seis@example.com" },
    { id: "u7", coachId: null, role: "client", email: "sin-coach@example.com" },
  ];
  const mirrors = [
    { id: "nuevo@example.com", coachId: "coach-a", email: "nuevo@example.com" },
    // Ya tiene cuenta con coach-a (Gmail canónico: puntos y +tag no cuentan).
    { id: "uno@example.com", coachId: "coach-a", email: "uno@example.com" },
    { id: "pending.b@gmail.com", coachId: "coach-b", email: "pending.b+x@gmail.com" },
    { id: "huerfano@example.com", email: "huerfano@example.com" },
  ];

  it("counts linked (role client, not deleted/disabled, not the coach itself) and pending per coach", () => {
    const counts = countClientsByCoach(users, mirrors);
    expect(counts.get("coach-a")).toEqual({ linked: 2, pending: 1 });
    expect(counts.get("coach-b")).toEqual({ linked: 1, pending: 1 });
    expect(counts.has("")).toBe(false);
  });

  it("countClientsForCoach ignores other coaches' docs", () => {
    expect(countClientsForCoach("coach-a", users, mirrors)).toEqual({ linked: 2, pending: 1 });
    expect(countClientsForCoach("nadie", users, mirrors)).toEqual({ linked: 0, pending: 0 });
  });

  it("dedupes a mirror against a linked account by the canonical Gmail address", () => {
    const counts = countClientsForCoach(
      "c",
      [{ id: "x", coachId: "c", role: "client", email: "manuhola@gmail.com" }],
      [{ id: "manu.hola@gmail.com", coachId: "c", email: "manu.hola@gmail.com" }],
    );
    expect(counts).toEqual({ linked: 1, pending: 0 });
  });
});

describe("setCoachMaxClientsSchema", () => {
  it("accepts an integer between 0 and 10000 with an optional note", () => {
    expect(setCoachMaxClientsSchema.parse({ coachId: "coach-a", maxClients: 100, note: "pagó" })).toEqual({
      coachId: "coach-a",
      maxClients: 100,
      note: "pagó",
    });
    expect(setCoachMaxClientsSchema.safeParse({ coachId: "coach-a", maxClients: 0 }).success).toBe(true);
  });

  it("rejects negatives, fractions, NaN, huge numbers and bad ids", () => {
    for (const maxClients of [-1, 2.5, Number.NaN, 10_001]) {
      expect(setCoachMaxClientsSchema.safeParse({ coachId: "coach-a", maxClients }).success).toBe(false);
    }
    for (const coachId of ["", "a/b", "__x__"]) {
      expect(setCoachMaxClientsSchema.safeParse({ coachId, maxClients: 3 }).success).toBe(false);
    }
    expect(isCoachPlanId("coach-a")).toBe(true);
  });

  it("caps the note at 500 characters", () => {
    expect(setCoachMaxClientsSchema.safeParse({ coachId: "c", maxClients: 3, note: "x".repeat(501) }).success).toBe(false);
  });
});

describe("sortCoachPlanRows", () => {
  const row = (over: Partial<CoachPlanRow>): CoachPlanRow => ({
    coachId: "c",
    coachName: "",
    coachEmail: "",
    linked: 0,
    pending: 0,
    used: 0,
    max: 3,
    hasPlan: false,
    atCap: false,
    note: null,
    updatedAtISO: null,
    ...over,
  });

  it("coaches at the cap first, then by usage, then by name", () => {
    const sorted = sortCoachPlanRows([
      row({ coachId: "b", coachName: "Bruno", used: 1 }),
      row({ coachId: "a", coachName: "Ana", used: 1 }),
      row({ coachId: "z", coachName: "Zoe", used: 3, atCap: true }),
      row({ coachId: "m", coachName: "Mara", used: 40, max: 100, hasPlan: true }),
    ]);
    expect(sorted.map((r) => r.coachId)).toEqual(["z", "m", "a", "b"]);
  });
});

describe("coachCapContactUrl", () => {
  it("links the «Quiero Corvo» form of the pricing page in the coach's language", () => {
    expect(coachCapContactUrl("es")).toBe("https://goldencrowvs.com/gc-fitness/precios/#quiero-corvo");
    expect(coachCapContactUrl("en")).toBe("https://goldencrowvs.com/en/gc-fitness/pricing/#get-corvo");
    expect(coachCapContactUrl("en-US")).toBe("https://goldencrowvs.com/en/gc-fitness/pricing/#get-corvo");
    expect(coachCapContactUrl(null)).toBe("https://goldencrowvs.com/gc-fitness/precios/#quiero-corvo");
  });
});
