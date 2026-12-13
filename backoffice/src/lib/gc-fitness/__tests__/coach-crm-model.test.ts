// coach-crm-model.test.ts — la forma pura del CRM de coaches (#584): normalizadores,
// zod, transiciones, derivados, selección en memoria y filtros de URL.

import {
  canTransitionStatus,
  civilDateInZone,
  civilDateToFollowUpInstant,
  coachCrmFiltersToQuery,
  coachCrmLeadInputSchema,
  compareLeads,
  countByStatus,
  decodeCoachCrmActivity,
  decodeCoachCrmLead,
  dedupeKeys,
  dueFollowUps,
  EMPTY_COACH_CRM_FILTERS,
  estimatedMonthlyUsd,
  isFollowUpDue,
  normalizeEmail,
  normalizeInstagram,
  normalizeWebsite,
  normalizeWhatsapp,
  parseCoachCrmFilters,
  selectCoachCrmLeads,
  type CoachCrmLead,
  type CoachCrmListFilters,
} from "@/lib/gc-fitness/coach-crm-model";

function lead(partial: Partial<CoachCrmLead> & { id: string }): CoachCrmLead {
  return {
    name: partial.id,
    brand: null,
    city: null,
    country: null,
    instagram: null,
    whatsapp: null,
    email: null,
    website: null,
    clientsEstimate: null,
    estimatedMonthlyUsd: null,
    source: "otro",
    status: "nuevo",
    owner: "admin@example.com",
    nextFollowUpAtISO: null,
    lastContactAtISO: null,
    notes: "",
    coachUid: null,
    createdAtISO: "2026-12-01T10:00:00.000Z",
    updatedAtISO: "2026-12-01T10:00:00.000Z",
    ...partial,
  };
}

describe("normalizeInstagram", () => {
  it.each([
    ["@AnaPerez.fit", "anaperez.fit"],
    ["anaperez.fit", "anaperez.fit"],
    ["https://www.instagram.com/AnaPerez.fit/?igsh=abc", "anaperez.fit"],
    ["instagram.com/ana_perez", "ana_perez"],
    ["  @ana  ", "ana"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeInstagram(input)).toBe(expected);
  });

  it("rejects garbage and empties", () => {
    expect(normalizeInstagram("")).toBeNull();
    expect(normalizeInstagram("   ")).toBeNull();
    expect(normalizeInstagram("ana perez")).toBeNull();
    expect(normalizeInstagram("a".repeat(31))).toBeNull();
    expect(normalizeInstagram(null)).toBeNull();
  });
});

describe("normalizeWhatsapp", () => {
  it.each([
    ["+54 9 11 5555-5555", "+5491155555555"],
    ["0054 9 11 5555 5555", "+5491155555555"],
    ["11 5555 5555", "+541155555555"],
    ["011 5555 5555", "+541155555555"],
    ["https://wa.me/5491155555555", "+5491155555555"],
    ["+1 (415) 555-0123", "+14155550123"],
    ["'+5493515555555", "+5493515555555"], // como vuelve de la exportación (guardia anti-fórmula)
  ])("%s → %s", (input, expected) => {
    expect(normalizeWhatsapp(input)).toBe(expected);
  });

  it("honours a different default country", () => {
    expect(normalizeWhatsapp("099 123 456", "598")).toBe("+59899123456");
  });

  it("rejects too short / too long / empty", () => {
    expect(normalizeWhatsapp("123")).toBeNull();
    expect(normalizeWhatsapp("+1234567890123456")).toBeNull();
    expect(normalizeWhatsapp("")).toBeNull();
    expect(normalizeWhatsapp(undefined)).toBeNull();
  });
});

describe("normalizeEmail / normalizeWebsite", () => {
  it("lowercases and validates emails", () => {
    expect(normalizeEmail("  Ana@Example.COM ")).toBe("ana@example.com");
    expect(normalizeEmail("not an email")).toBeNull();
    expect(normalizeEmail("")).toBeNull();
  });

  it("adds https:// and strips the trailing slash", () => {
    expect(normalizeWebsite("anaperez.fit/")).toBe("https://anaperez.fit");
    expect(normalizeWebsite("http://x.io/path/")).toBe("http://x.io/path");
    expect(normalizeWebsite("ftp://x")).toBeNull();
    expect(normalizeWebsite("")).toBeNull();
  });
});

describe("coachCrmLeadInputSchema", () => {
  it("normalizes every field and derives nothing by itself", () => {
    const parsed = coachCrmLeadInputSchema.parse({
      name: "  Ana   Pérez ",
      brand: "",
      city: "Córdoba",
      instagram: "@AnaPerez.fit",
      whatsapp: "11 5555 5555",
      email: "ANA@example.com",
      website: "anaperez.fit",
      clientsEstimate: "12",
      source: "instagram",
      owner: "Admin@Example.com",
      notes: "  hola ",
      nextFollowUpOn: "2026-12-20",
    });
    expect(parsed).toEqual({
      name: "Ana Pérez",
      brand: null,
      city: "Córdoba",
      country: null,
      instagram: "anaperez.fit",
      whatsapp: "+541155555555",
      email: "ana@example.com",
      website: "https://anaperez.fit",
      clientsEstimate: 12,
      source: "instagram",
      owner: "admin@example.com",
      notes: "hola",
      nextFollowUpOn: "2026-12-20",
    });
  });

  it("requires a name, rejects a bad handle / phone / email / estimate / date", () => {
    expect(() => coachCrmLeadInputSchema.parse({ name: "  " })).toThrow(/nombre/i);
    expect(() => coachCrmLeadInputSchema.parse({ name: "x", instagram: "ana perez" })).toThrow(/Instagram/);
    expect(() => coachCrmLeadInputSchema.parse({ name: "x", whatsapp: "12" })).toThrow(/WhatsApp/);
    expect(() => coachCrmLeadInputSchema.parse({ name: "x", email: "nope" })).toThrow(/Email/);
    expect(() => coachCrmLeadInputSchema.parse({ name: "x", clientsEstimate: "-1" })).toThrow(/Clientes/);
    expect(() => coachCrmLeadInputSchema.parse({ name: "x", clientsEstimate: "1.5" })).toThrow(/Clientes/);
    expect(() => coachCrmLeadInputSchema.parse({ name: "x", nextFollowUpOn: "20/12/2026" })).toThrow(/Fecha/);
  });

  it("defaults source to otro and empties to null", () => {
    const parsed = coachCrmLeadInputSchema.parse({ name: "x", clientsEstimate: "" });
    expect(parsed.source).toBe("otro");
    expect(parsed.clientsEstimate).toBeNull();
    expect(parsed.notes).toBe("");
  });
});

describe("canTransitionStatus", () => {
  it("allows any → any except into activo, and never same → same", () => {
    expect(canTransitionStatus("nuevo", "demo")).toBe(true);
    expect(canTransitionStatus("no_interesado", "contactado")).toBe(true);
    expect(canTransitionStatus("activo", "no_interesado")).toBe(true);
    expect(canTransitionStatus("prueba", "activo")).toBe(false);
    expect(canTransitionStatus("demo", "demo")).toBe(false);
  });
});

describe("estimatedMonthlyUsd / dedupeKeys", () => {
  it("applies the 2-per-client-up-to-10 then 1 rule", () => {
    expect(estimatedMonthlyUsd(null)).toBeNull();
    expect(estimatedMonthlyUsd(0)).toBe(0);
    expect(estimatedMonthlyUsd(10)).toBe(20);
    expect(estimatedMonthlyUsd(11)).toBe(21);
    expect(estimatedMonthlyUsd(25)).toBe(35);
  });

  it("emits one key per non-null identity", () => {
    expect(dedupeKeys({ instagram: "ana", email: null, whatsapp: "+54911" })).toEqual(["ig:ana", "wa:+54911"]);
    expect(dedupeKeys({ instagram: null, email: null, whatsapp: null })).toEqual([]);
  });
});

describe("follow-up dates", () => {
  it("stores the civil day as UTC noon and reads the same day in far zones", () => {
    const instant = civilDateToFollowUpInstant("2026-12-20");
    expect(instant.toISOString()).toBe("2026-12-20T12:00:00.000Z");
    expect(civilDateInZone(instant.toISOString(), "America/Argentina/Buenos_Aires")).toBe("2026-12-20");
    expect(civilDateInZone(instant.toISOString(), "Asia/Tokyo")).toBe("2026-12-20"); // UTC+9
    expect(civilDateInZone(instant.toISOString(), "Pacific/Honolulu")).toBe("2026-12-20"); // UTC-10
  });

  it("is due when the day is today or already past", () => {
    const tz = "America/Argentina/Buenos_Aires";
    expect(isFollowUpDue(lead({ id: "a", nextFollowUpAtISO: "2026-12-20T12:00:00.000Z" }), "2026-12-20", tz)).toBe(true);
    expect(isFollowUpDue(lead({ id: "a", nextFollowUpAtISO: "2026-12-19T12:00:00.000Z" }), "2026-12-20", tz)).toBe(true);
    expect(isFollowUpDue(lead({ id: "a", nextFollowUpAtISO: "2026-12-21T12:00:00.000Z" }), "2026-12-20", tz)).toBe(false);
    expect(isFollowUpDue(lead({ id: "a" }), "2026-12-20", tz)).toBe(false);
  });
});

describe("selectCoachCrmLeads", () => {
  const tz = "UTC";
  const today = "2026-12-20";
  const leads = [
    lead({ id: "overdue", status: "contactado", nextFollowUpAtISO: "2026-12-18T12:00:00.000Z", city: "Córdoba", owner: "a@x.com", source: "instagram" }),
    lead({ id: "today", status: "respondio", nextFollowUpAtISO: "2026-12-20T12:00:00.000Z", city: "cordoba", owner: "b@x.com" }),
    lead({ id: "future", status: "nuevo", nextFollowUpAtISO: "2026-12-25T12:00:00.000Z", brand: "Iron Box" }),
    lead({ id: "none-new", status: "nuevo", updatedAtISO: "2026-12-10T00:00:00.000Z", notes: "entrena en el parque" }),
    lead({ id: "none-old", status: "activo", updatedAtISO: "2026-12-01T00:00:00.000Z", nextFollowUpAtISO: "2026-12-01T12:00:00.000Z" }),
  ];

  it("orders by next follow-up first, then by updatedAt desc", () => {
    const ids = selectCoachCrmLeads(leads, EMPTY_COACH_CRM_FILTERS, today, tz).map((l) => l.id);
    expect(ids).toEqual(["none-old", "overdue", "today", "future", "none-new"]);
    expect([...leads].sort(compareLeads).map((l) => l.id)).toEqual(ids);
  });

  it("filters by status list, owner, source, city (accent/case-insensitive) and due today", () => {
    const pick = (f: Partial<typeof EMPTY_COACH_CRM_FILTERS>) =>
      selectCoachCrmLeads(leads, { ...EMPTY_COACH_CRM_FILTERS, ...f }, today, tz).map((l) => l.id);
    expect(pick({ status: ["nuevo"] })).toEqual(["future", "none-new"]);
    expect(pick({ status: ["nuevo", "respondio"] })).toEqual(["today", "future", "none-new"]);
    expect(pick({ owner: "a@x.com" })).toEqual(["overdue"]);
    expect(pick({ source: "instagram" })).toEqual(["overdue"]);
    expect(pick({ city: "CÓRDOBA" })).toEqual(["overdue", "today"]);
    expect(pick({ dueToday: true })).toEqual(["none-old", "overdue", "today"]);
  });

  it("searches across name, brand, notes… with every word required", () => {
    const pick = (q: string) => selectCoachCrmLeads(leads, { ...EMPTY_COACH_CRM_FILTERS, q }, today, tz).map((l) => l.id);
    expect(pick("iron")).toEqual(["future"]);
    expect(pick("PARQUE entrena")).toEqual(["none-new"]);
    expect(pick("cordoba")).toEqual(["overdue", "today"]);
    expect(pick("nada")).toEqual([]);
  });

  it("counts the funnel and lists due follow-ups excluding active coaches", () => {
    expect(countByStatus(leads)).toMatchObject({ nuevo: 2, contactado: 1, respondio: 1, activo: 1, demo: 0 });
    expect(dueFollowUps(leads, today, tz).map((l) => l.id)).toEqual(["overdue", "today"]);
  });
});

describe("URL filters", () => {
  it("parses the search params, dropping unknown statuses / sources", () => {
    expect(
      parseCoachCrmFilters({ status: "nuevo,bogus,demo", owner: "A@X.com", source: "instagram", city: " Córdoba ", due: "1", q: "ana" }),
    ).toEqual({ status: ["nuevo", "demo"], owner: "a@x.com", source: "instagram", city: "Córdoba", dueToday: true, q: "ana" });
    expect(parseCoachCrmFilters({ status: ["nuevo", "nuevo"], source: "tiktok" })).toEqual({
      ...EMPTY_COACH_CRM_FILTERS,
      status: ["nuevo"],
    });
    expect(parseCoachCrmFilters({})).toEqual(EMPTY_COACH_CRM_FILTERS);
  });

  it("round-trips through the query string", () => {
    const filters: CoachCrmListFilters = { status: ["nuevo", "demo"], owner: "a@x.com", source: "evento", city: "Rosario", dueToday: true, q: "ana" };
    const qs = coachCrmFiltersToQuery(filters);
    expect(parseCoachCrmFilters(Object.fromEntries(new URLSearchParams(qs)))).toEqual({ ...filters, status: ["nuevo", "demo"] });
    expect(coachCrmFiltersToQuery(EMPTY_COACH_CRM_FILTERS)).toBe("");
  });
});

describe("decoders", () => {
  it("decodes a Firestore doc tolerantly and derives the estimate when missing", () => {
    const decoded = decodeCoachCrmLead("abc", {
      name: "Ana",
      clientsEstimate: 12,
      status: "weird",
      source: 3,
      nextFollowUpAt: { toDate: () => new Date("2026-12-20T12:00:00.000Z") },
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      notes: null,
    });
    expect(decoded).toMatchObject({
      id: "abc",
      name: "Ana",
      clientsEstimate: 12,
      estimatedMonthlyUsd: 22,
      status: "nuevo",
      source: "otro",
      nextFollowUpAtISO: "2026-12-20T12:00:00.000Z",
      createdAtISO: "2026-12-01T00:00:00.000Z",
      notes: "",
      owner: "",
    });
  });

  it("decodes an activity, falling back to note on an unknown type", () => {
    expect(decodeCoachCrmActivity("a1", { type: "nope", channel: "whatsapp", fromStatus: "nuevo", toStatus: "x" })).toMatchObject({
      type: "note",
      channel: "whatsapp",
      fromStatus: "nuevo",
      toStatus: null,
    });
  });
});
