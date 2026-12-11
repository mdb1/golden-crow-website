// add-mobility-exercises.test.ts — #562 (GC Fitness 2.4.0, mobility routines, spec D8).
//
// `scripts/add-mobility-exercises.cjs` creates the mobility drills in prod; the generator
// (`exercise-standard-library.ts`, `flexibility` group) is the source of truth that the
// general sync re-writes with `merge: true`. If the two disagree on an id, a later sync
// would create a SECOND doc for the same drill (the #1111 twin class); if they disagree
// on name/metric/groups, the sync would silently flip them. So the first thing pinned
// here is that every ITEM is a generator entry, field by field. The rest are the data
// invariants the script also throws on, checked without credentials.

import { STANDARD_LIBRARY_EXERCISES } from "../../src/lib/gc-fitness/exercise-standard-library";
import { EQUIPMENT, MUSCLE_GROUPS } from "../../src/lib/gc-fitness/exercise-vocabulary";
import * as fs from "node:fs";
import * as path from "node:path";

interface MobilityItem {
  docId: string;
  name: { en: string; es: string };
  metric: "reps" | "time";
  equipment: string[];
  muscleGroups: string[];
  targetMuscles: string[];
  secondaryMuscles: string[];
  variations?: string[];
  description: { en: string; es: string };
  keywords: string[];
  en: string[];
  es: string[];
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const script = require("../add-mobility-exercises.cjs") as {
  ITEMS: MobilityItem[];
  RETAG_TARGETS: readonly string[];
  RETAG_LEGACY_TARGETS: readonly string[];
  PRIMARY: string;
  buildDoc: (item: MobilityItem, gifUrl: string | null) => Record<string, unknown>;
  validateItems: (items: MobilityItem[]) => void;
  normalizedName: (raw: unknown) => string;
  stripParenthetical: (raw: unknown) => string;
  attachGifs: (...args: unknown[]) => Promise<void>;
  attachDecision: (input: { exists: boolean; data?: Record<string, unknown> | null; hasLocalGif: boolean }) => string;
  ATTACH_DECISIONS: readonly string[];
};

const { ITEMS, RETAG_TARGETS, RETAG_LEGACY_TARGETS, PRIMARY, buildDoc, validateItems, normalizedName, stripParenthetical } = script;
const generatorById = new Map(STANDARD_LIBRARY_EXERCISES.map((e) => [e.exerciseId, e]));

function duplicates(values: string[]): string[] {
  return [...new Set(values.filter((v, i) => values.indexOf(v) !== i))].sort();
}

describe("add-mobility-exercises ITEMS (#562)", () => {
  it("covers the 16 new flexibility families, with unique ids in the std-flexibility-<slug>-<equipment> form", () => {
    expect(ITEMS).toHaveLength(16);
    expect(duplicates(ITEMS.map((i) => i.docId))).toEqual([]);
    for (const it of ITEMS) {
      expect(it.docId).toMatch(/^std-flexibility-[a-z0-9]+(?:-[a-z0-9]+)*-(?:bodyweight|resistance-band)$/);
    }
  });

  it("every item IS a generator entry: same id, name, metric, equipment and muscle groups", () => {
    for (const it of ITEMS) {
      const gen = generatorById.get(it.docId);
      expect(gen).toBeDefined();
      // Names carry accents in the script (what coaches read) while the generator is
      // accent-free; compare on the normalized key, the same one the apps dedupe by.
      expect(normalizedName(it.name.en)).toBe(normalizedName(gen!.name.en));
      expect(normalizedName(it.name.es)).toBe(normalizedName(gen!.name.es));
      expect(it.metric).toBe(gen!.metric);
      expect(it.equipment).toEqual(gen!.equipment);
      expect(it.muscleGroups).toEqual(gen!.muscleGroups);
    }
  });

  it("the generator's flexibility group gained exactly these 16 ids (no family without a script item)", () => {
    const scripted = new Set(ITEMS.map((i) => i.docId));
    const generatorFlexibility = STANDARD_LIBRARY_EXERCISES.filter((e) => e.exerciseId.startsWith("std-flexibility-"));
    // 24 pre-#562 families (26 docs with the two bench variants) + 16 new ones.
    expect(generatorFlexibility).toHaveLength(26 + 16);
    expect(generatorFlexibility.filter((e) => scripted.has(e.exerciseId))).toHaveLength(16);
  });

  it("primary is flexibility and is the FIRST muscle group; every group and equipment is vocabulary", () => {
    const groups = new Set<string>(MUSCLE_GROUPS);
    const equipment = new Set<string>(EQUIPMENT);
    expect(PRIMARY).toBe("flexibility");
    for (const it of ITEMS) {
      expect(it.muscleGroups[0]).toBe("flexibility");
      expect(it.muscleGroups.length).toBeGreaterThanOrEqual(1);
      expect(it.muscleGroups.length).toBeLessThanOrEqual(8);
      expect(it.muscleGroups.every((g) => groups.has(g))).toBe(true);
      expect(duplicates(it.muscleGroups)).toEqual([]);
      expect(it.equipment).toHaveLength(1);
      expect(equipment.has(it.equipment[0])).toBe(true);
    }
  });

  it("EN/ES instruction steps: same count on both sides, 3–5 steps, no blank step", () => {
    for (const it of ITEMS) {
      expect(it.en.length).toBe(it.es.length);
      expect(it.en.length).toBeGreaterThanOrEqual(3);
      expect(it.en.length).toBeLessThanOrEqual(5);
      expect([...it.en, ...it.es].every((s) => s.trim().length > 0 && s === s.trim())).toBe(true);
    }
    expect(() => validateItems(ITEMS)).not.toThrow();
    expect(() => validateItems([{ ...ITEMS[0], es: ITEMS[0].es.slice(1) }])).toThrow(/Step count mismatch/);
  });

  it("metric is reps or time; the four holds are time", () => {
    const holds = ITEMS.filter((i) => i.metric === "time").map((i) => i.docId).sort();
    expect(holds).toEqual([
      "std-flexibility-couch-stretch-bodyweight",
      "std-flexibility-deep-squat-hold-bodyweight",
      "std-flexibility-frog-stretch-bodyweight",
      "std-flexibility-hip-flexor-lunge-stretch-bodyweight",
    ]);
    expect(ITEMS.every((i) => i.metric === "reps" || i.metric === "time")).toBe(true);
  });

  it("bilingual content everywhere: name, description, keywords (trimmed, unique), target muscles", () => {
    for (const it of ITEMS) {
      expect(it.name.en.trim()).not.toBe("");
      expect(it.name.es.trim()).not.toBe("");
      expect(it.name.en).not.toBe(it.name.es);
      expect(it.description.en.trim()).not.toBe("");
      expect(it.description.es.trim()).not.toBe("");
      expect(it.keywords.every((k) => k === k.trim() && k.length > 0)).toBe(true);
      expect(duplicates(it.keywords)).toEqual([]);
      expect(it.keywords).toContain("Movilidad");
      expect(it.targetMuscles.length).toBeGreaterThan(0);
    }
  });

  it("no item shares a display name (parenthetical stripped) with a pre-existing generator entry", () => {
    const scripted = new Set(ITEMS.map((i) => i.docId));
    const existingNames = new Set(
      STANDARD_LIBRARY_EXERCISES.filter((e) => !scripted.has(e.exerciseId)).flatMap((e) => [
        normalizedName(stripParenthetical(e.name.en)),
        normalizedName(stripParenthetical(e.name.es)),
      ]),
    );
    const clashes = ITEMS.filter(
      (i) =>
        existingNames.has(normalizedName(stripParenthetical(i.name.en))) ||
        existingNames.has(normalizedName(stripParenthetical(i.name.es))),
    ).map((i) => i.docId);
    expect(clashes).toEqual([]);
  });

  it("buildDoc writes the D8 shape: primary flexibility, factor 0, deletedAt null, standard-library tags", () => {
    const doc = buildDoc(ITEMS[0], null);
    expect(doc).toMatchObject({
      id: ITEMS[0].docId,
      primaryMuscleGroup: "flexibility",
      bodyweightLoadFactor: 0,
      tracksWeight: false,
      deletedAt: null,
      deleted: false,
      ownerId: null,
      source: "wger",
      tags: ["standard-library"],
      version: 1,
      bodyParts: ["FLEXIBILITY"],
      gifUrl: null,
      thumbnailURL: null,
    });
    expect(doc.instructions).toEqual({ en: ITEMS[0].en, es: ITEMS[0].es });
    expect(doc.overview).toBe(ITEMS[0].description.en);
    const withGif = buildDoc(ITEMS[0], "https://example.invalid/x.gif");
    expect(withGif.gifUrl).toBe("https://example.invalid/x.gif");
    expect(withGif.thumbnailURL).toBe("https://example.invalid/x.gif");
  });

  it("the --retag targets are generator entries that already carry flexibility (same change, both sides)", () => {
    expect([...RETAG_TARGETS]).toEqual([
      "std-warmup-world-s-greatest-stretch-bodyweight",
      "std-warmup-warm-up-hips-bodyweight",
      "std-core-dead-bug-bodyweight",
      "std-core-dead-bug-medicine-ball",
    ]);
    for (const id of RETAG_TARGETS) {
      const gen = generatorById.get(id);
      expect(gen).toBeDefined();
      expect(gen!.muscleGroups).toContain("flexibility");
      // Retag only: the primary (first) group is untouched.
      expect(gen!.muscleGroups[0]).not.toBe("flexibility");
    }
  });

  it("#575 — the legacy retag targets are numeric twins of a std-* retag target, never generator ids", () => {
    expect([...RETAG_LEGACY_TARGETS]).toEqual(["0276"]);
    for (const id of RETAG_LEGACY_TARGETS) {
      expect(generatorById.has(id)).toBe(false);
      expect(id).toMatch(/^\d{4}$/);
    }
  });
});

// 2.4.2 — `--attach-gifs`. The create pass never overwrites an existing doc, so a GIF dropped
// in the assets folder AFTER the doc was created could never reach prod ("re-run to attach"
// was documented but impossible). This pass fills ONLY live docs with no media; the decision
// is pure so every branch is pinned here without credentials.
describe("--attach-gifs (2.4.2)", () => {
  const { attachDecision, ATTACH_DECISIONS, attachGifs } = script;
  const live = { deletedAt: null, deleted: false, gifUrl: null };

  it("exports the pass, the pure decision and the frozen list of outcomes", () => {
    expect(typeof attachGifs).toBe("function");
    expect(typeof attachDecision).toBe("function");
    expect([...ATTACH_DECISIONS]).toEqual(["skip:missing", "skip:not-live", "skip:has-media", "skip:no-local-gif", "attach"]);
    expect(Object.isFrozen(ATTACH_DECISIONS)).toBe(true);
  });

  it.each([
    ["missing doc", { exists: false, data: null, hasLocalGif: true }, "skip:missing"],
    ["deletedAt set", { exists: true, data: { ...live, deletedAt: "2026-01-01" }, hasLocalGif: true }, "skip:not-live"],
    ["deleted: true", { exists: true, data: { ...live, deleted: true }, hasLocalGif: true }, "skip:not-live"],
    ["merged away", { exists: true, data: { ...live, mergedInto: "0276" }, hasLocalGif: true }, "skip:not-live"],
    ["already has a gif, no local gif", { exists: true, data: { ...live, gifUrl: "https://x/y.gif" }, hasLocalGif: false }, "skip:has-media"],
    ["no media, no local gif", { exists: true, data: live, hasLocalGif: false }, "skip:no-local-gif"],
    ["gifUrl undefined, no local gif", { exists: true, data: { deletedAt: null }, hasLocalGif: false }, "skip:no-local-gif"],
    ["no media + local gif", { exists: true, data: live, hasLocalGif: true }, "attach"],
    ["empty gifUrl counts as no media", { exists: true, data: { ...live, gifUrl: "  " }, hasLocalGif: true }, "attach"],
  ])("%s → %s", (_label, input, expected) => {
    expect(attachDecision(input)).toBe(expected);
  });

  it("never overwrites: existing media wins over a local gif", () => {
    expect(attachDecision({ exists: true, data: { ...live, gifUrl: "https://x/y.gif" }, hasLocalGif: true })).toBe("skip:has-media");
  });

  it("checks in order: missing → not-live → has-media → no-local-gif → attach", () => {
    // A deleted doc that also has media and no local gif reports not-live first.
    expect(attachDecision({ exists: true, data: { deletedAt: "x", gifUrl: "https://x/y.gif" }, hasLocalGif: false })).toBe("skip:not-live");
    expect(attachDecision({ exists: false, data: { deletedAt: "x" }, hasLocalGif: false })).toBe("skip:missing");
  });

  it("the header documents --attach-gifs and no longer promises the impossible re-run", () => {
    const src = fs.readFileSync(path.join(__dirname, "../add-mobility-exercises.cjs"), "utf8");
    const header = src.slice(0, src.indexOf('"use strict"'));
    expect(header).toContain("--attach-gifs");
    expect(src).not.toContain("re-run to attach");
  });
});
