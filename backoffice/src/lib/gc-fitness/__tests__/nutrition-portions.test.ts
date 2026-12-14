// nutrition-portions.test.ts — «porciones por grupo» (website#654, contract gc-fitness#1839).
//
// The count formatter is a twin of the Swift/Kotlin one; when
// `twin-vectors/nutrition-portions-vectors.json` lands in gc-fitness it gets mirrored here
// like the other vectors. Until then these cases ARE the contract's examples.

import {
  decodeMealPortionFields,
  decodeNutritionPortions,
  formatPortionCount,
  formatPortionsLine,
  localizedFromDraft,
  mealPortionPayload,
  mealPortionWireFields,
  nutritionPortionSchema,
  parseNutritionPortionGroup,
  portionDraftsFromWire,
  portionGroupLabel,
  portionGuideForWire,
  portionsFromDrafts,
  NUTRITION_PORTION_GROUPS,
} from "../nutrition-portions";

describe("formatPortionCount", () => {
  it.each([
    [1, "es", "1"],
    [1, "en", "1"],
    [1.5, "es", "1,5"],
    [1.5, "en", "1.5"],
    [0.5, "es", "0,5"],
    [0.5, "en", "0.5"],
    [2.0, "es", "2"],
    [20, "en", "20"],
    [0.25, "es", "0,3"],
    [1.04, "en", "1"],
    [3.96, "es", "4"],
  ])("%p in %s → %p", (count, locale, expected) => {
    expect(formatPortionCount(count, locale)).toBe(expected);
  });

  it("treats es-AR / en-US like their language", () => {
    expect(formatPortionCount(1.5, "es-AR")).toBe("1,5");
    expect(formatPortionCount(1.5, "en-US")).toBe("1.5");
  });

  it("renders nothing for a non-finite count", () => {
    expect(formatPortionCount(Number.NaN, "es")).toBe("");
  });
});

describe("group labels", () => {
  it("match the contract exactly (es/en)", () => {
    const es = NUTRITION_PORTION_GROUPS.map((group) => portionGroupLabel(group, "es"));
    const en = NUTRITION_PORTION_GROUPS.map((group) => portionGroupLabel(group, "en"));
    expect(es).toEqual(["Proteína", "Carbohidrato", "Grasa", "Lácteo", "Fruta", "Verdura", "Otro"]);
    expect(en).toEqual(["Protein", "Carb", "Fat", "Dairy", "Fruit", "Vegetable", "Other"]);
  });

  it("an unknown raw decodes as other", () => {
    expect(parseNutritionPortionGroup("legumes")).toBe("other");
    expect(parseNutritionPortionGroup(undefined)).toBe("other");
    expect(parseNutritionPortionGroup("dairy")).toBe("dairy");
  });
});

describe("formatPortionsLine", () => {
  const portions = [
    { group: "protein" as const, count: 1 },
    { group: "carbs" as const, count: 1 },
    { group: "fat" as const, count: 0.5 },
  ];

  it("«1 proteína · 1 carbohidrato · 0,5 grasa»", () => {
    expect(formatPortionsLine(portions, "es")).toBe("1 proteína · 1 carbohidrato · 0,5 grasa");
    expect(formatPortionsLine(portions, "en")).toBe("1 protein · 1 carb · 0.5 fat");
  });

  it("an `other` with a label shows the label as typed", () => {
    const line = formatPortionsLine(
      [{ group: "other", count: 1, label: { es: "Frutos secos", en: "Nuts" } }],
      "es",
    );
    expect(line).toBe("1 Frutos secos");
    expect(formatPortionsLine([{ group: "other", count: 2 }], "en")).toBe("2 other");
  });

  it("is empty with no portions", () => {
    expect(formatPortionsLine(undefined, "es")).toBe("");
    expect(formatPortionsLine([], "es")).toBe("");
  });
});

describe("forgiving decode", () => {
  it("maps unknown groups to other and DROPS unusable counts", () => {
    expect(
      decodeNutritionPortions([
        { group: "protein", count: 1 },
        { group: "mystery", count: 2 },
        { group: "fat", count: "1" },
        { group: "fat", count: Number.NaN },
        { group: "fat", count: 0 },
        { group: "fat", count: -1 },
        null,
        "junk",
      ]),
    ).toEqual([
      { group: "protein", count: 1 },
      { group: "other", count: 2 },
    ]);
  });

  it("not an array ⇒ []", () => {
    expect(decodeNutritionPortions(undefined)).toEqual([]);
    expect(decodeNutritionPortions({ group: "protein" })).toEqual([]);
  });

  it("meal fields: keys present only when there is something in them", () => {
    expect(decodeMealPortionFields({})).toEqual({});
    expect(decodeMealPortionFields({ portions: [], portionsNote: { es: "", en: "" } })).toEqual({});
    expect(
      decodeMealPortionFields({
        portions: [{ group: "dairy", count: 1 }],
        portionsNote: { es: "1 lácteo = 1 vaso de leche", en: "" },
      }),
    ).toEqual({
      portions: [{ group: "dairy", count: 1 }],
      portionsNote: { es: "1 lácteo = 1 vaso de leche", en: "" },
    });
  });
});

describe("nutritionPortionSchema", () => {
  it.each([0.5, 1, 1.5, 20])("accepts %p", (count) => {
    expect(nutritionPortionSchema.safeParse({ group: "protein", count }).success).toBe(true);
  });

  it.each([0, -1, 0.3, 20.5, 21])("rejects %p", (count) => {
    expect(nutritionPortionSchema.safeParse({ group: "protein", count }).success).toBe(false);
  });

  it("rejects an unknown group at INPUT (decode is forgiving, the editor is not)", () => {
    expect(nutritionPortionSchema.safeParse({ group: "legumes", count: 1 }).success).toBe(false);
  });
});

describe("wire fields — never [], \"\" or undefined", () => {
  it("omits both keys when empty", () => {
    expect(mealPortionWireFields({})).toEqual({});
    expect(mealPortionWireFields({ portions: [], portionsNote: { es: " ", en: "" } })).toEqual({});
  });

  it("keeps `label` only on other, and fills the English slot from the Spanish one", () => {
    const fields = mealPortionWireFields({
      portions: [
        { group: "protein", count: 1, label: { es: "ignored", en: "" } },
        { group: "other", count: 0.5, label: { es: "Frutos secos", en: "" } },
        { group: "other", count: 1, label: { es: "", en: "" } },
      ],
      portionsNote: { es: "1 proteína = 2 huevos", en: "" },
    });
    expect(fields).toEqual({
      portions: [
        { group: "protein", count: 1 },
        { group: "other", count: 0.5, label: { es: "Frutos secos", en: "Frutos secos" } },
        { group: "other", count: 1 },
      ],
      portionsNote: { es: "1 proteína = 2 huevos", en: "1 proteína = 2 huevos" },
    });
    const serialized = JSON.stringify(fields, (_k, v) => (v === undefined ? "__U__" : v));
    expect(serialized).not.toContain("__U__");
  });

  it("portionGuide: null when blank", () => {
    expect(portionGuideForWire(null)).toBeNull();
    expect(portionGuideForWire({ es: "  ", en: "" })).toBeNull();
    expect(portionGuideForWire({ es: "Guía", en: "Guide" })).toEqual({ es: "Guía", en: "Guide" });
  });
});

describe("editor drafts", () => {
  let n = 0;
  const mint = () => `k${++n}`;

  it("round-trips wire → drafts → payload", () => {
    const drafts = portionDraftsFromWire(
      [
        { group: "carbs", count: 1.5 },
        { group: "other", count: 1, label: { es: "Frutos secos", en: "Nuts" } },
      ],
      mint,
    );
    expect(drafts.map((d) => [d.group, d.count, d.label, d.labelEn])).toEqual([
      ["carbs", "1.5", "", ""],
      ["other", "1", "Frutos secos", "Nuts"],
    ]);
    expect(portionsFromDrafts(drafts)).toEqual([
      { group: "carbs", count: 1.5 },
      { group: "other", count: 1, label: { es: "Frutos secos", en: "Nuts" } },
    ]);
  });

  it("accepts «1,5», drops a blank count, sends an unparseable one as 0 (schema says why)", () => {
    expect(
      portionsFromDrafts([
        { key: "a", group: "fat", count: "1,5", label: "", labelEn: "" },
        { key: "b", group: "fat", count: "  ", label: "", labelEn: "" },
        { key: "c", group: "fat", count: "abc", label: "", labelEn: "" },
      ]),
    ).toEqual([
      { group: "fat", count: 1.5 },
      { group: "fat", count: 0 },
    ]);
  });

  it("mealPortionPayload posts nothing for an untouched meal", () => {
    expect(mealPortionPayload({})).toEqual({});
    expect(mealPortionPayload({ portions: [], portionsNote: "", portionsNoteEn: "" })).toEqual({});
  });

  it("localizedFromDraft", () => {
    expect(localizedFromDraft("", "")).toBeNull();
    expect(localizedFromDraft("Hola", "")).toEqual({ es: "Hola", en: "Hola" });
    expect(localizedFromDraft("", "Hi")).toEqual({ es: "Hi", en: "Hi" });
  });
});
