// nutrition-portions.ts
// «Porciones por grupo» (website#654, contract in gc-fitness#1839): besides the A/B/C
// options, a meal may be loaded as portions per food group ("1 proteína · 1 carbohidrato ·
// 0,5 grasa") with a free equivalences note under it, and a plan/template may carry ONE
// portion guide for the whole plan. Options and portions coexist; neither is required.
//
// NO `"use server"` — pure and synchronous, so Jest exercises it directly and both the
// client editors and the Server Actions import it. A synchronous export inside a
// server-action file passes the whole suite and dies in `next build` (#785).
//
// ── WIRE RULES (the apps decode what we write) ──────────────────────────────────────
// • `portions` absent or `[]` ⇒ no portions. We NEVER write `[]` nor `""`: an empty value
//   is OMITTED (new docs / frozen copies) or DELETED (top-level update) — Swift Codable
//   keeps it optional, but a stray empty array on every doc is noise the apps must handle.
// • group raws are the enum below; an unknown raw decodes as `"other"`.
// • `count` > 0, step 0.5, ≤ 20. A non-finite / non-positive count DROPS the portion.
// • `label` only means something for `"other"`.
// • The Admin SDK rejects `undefined` values: every optional key goes in by conditional
//   spread, never as `key: undefined`.

import { z } from "zod";

import { parseDecimalInput } from "./decimal-input";
import type { LocalizedText } from "./nutrition-schema";

export const NUTRITION_PORTION_GROUPS = [
  "protein",
  "carbs",
  "fat",
  "dairy",
  "fruit",
  "vegetable",
  "other",
] as const;
export type NutritionPortionGroup = (typeof NUTRITION_PORTION_GROUPS)[number];

export interface NutritionPortion {
  group: NutritionPortionGroup;
  count: number;
  label?: LocalizedText | null;
}

export const MAX_PORTION_COUNT = 20;
export const PORTION_COUNT_STEP = 0.5;
export const MAX_PORTIONS_PER_MEAL = 12;
export const MAX_PORTIONS_NOTE_LENGTH = 2000;
export const MAX_PORTION_GUIDE_LENGTH = 4000;

type PortionLocale = "es" | "en";

/** Group labels — IDENTICAL on iOS / Android / web (contract gc-fitness#1839). */
const GROUP_LABELS: Record<NutritionPortionGroup, LocalizedText> = {
  protein: { es: "Proteína", en: "Protein" },
  carbs: { es: "Carbohidrato", en: "Carb" },
  fat: { es: "Grasa", en: "Fat" },
  dairy: { es: "Lácteo", en: "Dairy" },
  fruit: { es: "Fruta", en: "Fruit" },
  vegetable: { es: "Verdura", en: "Vegetable" },
  other: { es: "Otro", en: "Other" },
};

function asLocale(locale: string): PortionLocale {
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

/** Forgiving decode: an unknown raw falls back to `"other"`, never throws. */
export function parseNutritionPortionGroup(raw: unknown): NutritionPortionGroup {
  return NUTRITION_PORTION_GROUPS.includes(raw as NutritionPortionGroup)
    ? (raw as NutritionPortionGroup)
    : "other";
}

/** The capitalized group label («Proteína» / «Protein») — select options, headings. */
export function portionGroupLabel(group: NutritionPortionGroup, locale: string): string {
  return GROUP_LABELS[group][asLocale(locale)];
}

/**
 * `count` with at most one decimal and the locale separator: 1 → «1», 1.5 → «1,5» (es) /
 * «1.5» (en), 0.25 → «0,3». No Intl on purpose: ICU data differs between Node builds and
 * this string must match the Swift/Kotlin twins byte for byte.
 */
export function formatPortionCount(count: number, locale: string): string {
  if (!Number.isFinite(count)) return "";
  const rounded = Math.round(count * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return asLocale(locale) === "es" ? text.replace(".", ",") : text;
}

/**
 * The label a portion renders with inside a sentence: the group label lower-cased
 * («proteína»), or — for `"other"` with a typed label — that label as the coach wrote it.
 */
export function portionDisplayLabel(portion: NutritionPortion, locale: string): string {
  const lang = asLocale(locale);
  if (portion.group === "other" && portion.label) {
    const typed = (portion.label[lang] || portion.label[lang === "es" ? "en" : "es"] || "").trim();
    if (typed) return typed;
  }
  return GROUP_LABELS[portion.group][lang].toLocaleLowerCase(lang);
}

/** «1 proteína · 1 carbohidrato · 0,5 grasa». Empty string for no portions. */
export function formatPortionsLine(
  portions: readonly NutritionPortion[] | null | undefined,
  locale: string,
): string {
  return (portions ?? [])
    .map((portion) => `${formatPortionCount(portion.count, locale)} ${portionDisplayLabel(portion, locale)}`)
    .join(" · ");
}

// ── Decode ──────────────────────────────────────────────────────────────────────────

function decodeLocalized(raw: unknown): LocalizedText | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as { en?: unknown; es?: unknown };
  const en = typeof value.en === "string" ? value.en : "";
  const es = typeof value.es === "string" ? value.es : "";
  if (en.trim() === "" && es.trim() === "") return null;
  return { en, es };
}

/** One portion, or `null` when its count is unusable (the portion is dropped). */
export function decodeNutritionPortion(raw: unknown): NutritionPortion | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const count = data.count;
  if (typeof count !== "number" || !Number.isFinite(count) || count <= 0) return null;
  const group = parseNutritionPortionGroup(data.group);
  const label = decodeLocalized(data.label);
  return { group, count, ...(label ? { label } : {}) };
}

/** Forgiving list decode: not an array ⇒ `[]`; bad entries are skipped. */
export function decodeNutritionPortions(raw: unknown): NutritionPortion[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(decodeNutritionPortion)
    .filter((portion): portion is NutritionPortion => portion !== null);
}

/** `portionsNote` / `portionGuide`: a `{en, es}` with some text, or `null`. */
export function decodePortionText(raw: unknown): LocalizedText | null {
  return decodeLocalized(raw);
}

/**
 * The portion fields of a frozen/library meal, decoded and ready to spread into the
 * decoded meal. Keys are present only when there is something in them.
 */
export function decodeMealPortionFields(data: Record<string, unknown>): {
  portions?: NutritionPortion[];
  portionsNote?: LocalizedText;
} {
  const portions = decodeNutritionPortions(data.portions);
  const note = decodePortionText(data.portionsNote);
  return {
    ...(portions.length > 0 ? { portions } : {}),
    ...(note ? { portionsNote: note } : {}),
  };
}

// ── Zod (what the editors submit) ───────────────────────────────────────────────────

const portionLabelSchema = z.object({
  en: z.string().trim().max(60),
  es: z.string().trim().max(60),
});

export const nutritionPortionSchema = z.object({
  group: z.enum(NUTRITION_PORTION_GROUPS),
  count: z
    .number()
    .gt(0, "La cantidad de una porción tiene que ser mayor a 0")
    .max(MAX_PORTION_COUNT, `Una porción no puede superar ${MAX_PORTION_COUNT}`)
    .refine(
      (value) => Number.isInteger(value / PORTION_COUNT_STEP),
      "Las porciones van de a 0,5",
    ),
  label: portionLabelSchema.nullish(),
});

export const nutritionPortionsSchema = z
  .array(nutritionPortionSchema)
  .max(MAX_PORTIONS_PER_MEAL)
  .optional();

export const portionsNoteSchema = z
  .object({
    en: z.string().trim().max(MAX_PORTIONS_NOTE_LENGTH),
    es: z.string().trim().max(MAX_PORTIONS_NOTE_LENGTH),
  })
  .nullish();

export const portionGuideSchema = z
  .object({
    en: z.string().trim().max(MAX_PORTION_GUIDE_LENGTH),
    es: z.string().trim().max(MAX_PORTION_GUIDE_LENGTH),
  })
  .nullish();

// ── Wire (what the Server Actions write) ────────────────────────────────────────────

type PortionInput = {
  group: NutritionPortionGroup;
  count: number;
  label?: { en: string; es: string } | null;
};

function textOrNull(text: { en: string; es: string } | null | undefined): LocalizedText | null {
  if (!text) return null;
  const es = text.es.trim();
  const en = text.en.trim();
  if (es === "" && en === "") return null;
  // Both slots filled: "no translation" must not mean "blank in English".
  return { es: es || en, en: en || es };
}

/** Normalized portions for the wire; `label` kept only for `"other"` with text. */
export function portionsForWire(
  portions: readonly PortionInput[] | null | undefined,
): NutritionPortion[] {
  return (portions ?? [])
    .filter((portion) => Number.isFinite(portion.count) && portion.count > 0)
    .map((portion) => {
      const label = portion.group === "other" ? textOrNull(portion.label) : null;
      return {
        group: portion.group,
        count: portion.count,
        ...(label ? { label } : {}),
      };
    });
}

/**
 * The `portions` / `portionsNote` keys of a meal as they go on the wire — ABSENT when
 * empty, never `[]`, `""` or `undefined`. Spread it into the meal object.
 */
export function mealPortionWireFields(meal: {
  portions?: readonly PortionInput[] | null;
  portionsNote?: { en: string; es: string } | null;
}): { portions?: NutritionPortion[]; portionsNote?: LocalizedText } {
  const portions = portionsForWire(meal.portions);
  const note = textOrNull(meal.portionsNote);
  return {
    ...(portions.length > 0 ? { portions } : {}),
    ...(note ? { portionsNote: note } : {}),
  };
}

/** The plan/template `portionGuide`, or `null` when empty (caller omits/deletes it). */
export function portionGuideForWire(
  guide: { en: string; es: string } | null | undefined,
): LocalizedText | null {
  return textOrNull(guide);
}

// ── Editor drafts (shared by the library dialogs and the assign form) ───────────────

/** One editable portion row. `count` is the typed text («1,5» and «1.5» both parse). */
export interface PortionDraft {
  key: string;
  group: NutritionPortionGroup;
  count: string;
  /** Free label, only read when `group === "other"`. */
  label: string;
  labelEn: string;
}

/** Wire/frozen portions → editor rows. Counts render with a dot so they re-parse as-is. */
export function portionDraftsFromWire(
  portions: readonly NutritionPortion[] | null | undefined,
  mintKey: () => string,
): PortionDraft[] {
  return decodeNutritionPortions(portions ?? []).map((portion) => ({
    key: mintKey(),
    group: portion.group,
    count: String(portion.count),
    label: portion.label ? portion.label.es || portion.label.en : "",
    labelEn: portion.label ? portion.label.en || portion.label.es : "",
  }));
}

/**
 * Editor rows → the `portions` the actions validate. A row whose count was left BLANK is
 * dropped (same as an empty option); one that does not parse goes through as `0` so the
 * schema answers with its own message instead of "expected number, received NaN".
 */
export function portionsFromDrafts(
  drafts: readonly PortionDraft[] | null | undefined,
): PortionInput[] {
  return (drafts ?? [])
    .filter((draft) => draft.count.trim() !== "")
    .map((draft) => {
      const parsed = parseDecimalInput(draft.count);
      const label =
        draft.group === "other" ? localizedFromDraft(draft.label, draft.labelEn) : null;
      return {
        group: draft.group,
        count: Number.isFinite(parsed) ? parsed : 0,
        ...(label ? { label } : {}),
      };
    });
}

/**
 * `{es, en}` from a typed Spanish text + optional English one; `null` when both are blank.
 * The English slot falls back to the Spanish text — "no translation" ≠ "blank in English".
 */
export function localizedFromDraft(es: string, en: string): LocalizedText | null {
  const esText = es.trim();
  const enText = en.trim();
  if (esText === "" && enText === "") return null;
  return { es: esText || enText, en: enText || esText };
}

/**
 * The portion keys of one meal's editor payload — `portions` / `portionsNote` present only
 * when there is something in them, so an untouched meal posts exactly what it posted
 * before #654.
 */
export function mealPortionPayload(draft: {
  portions?: readonly PortionDraft[] | null;
  portionsNote?: string | null;
  portionsNoteEn?: string | null;
}): { portions?: PortionInput[]; portionsNote?: LocalizedText } {
  const portions = portionsFromDrafts(draft.portions);
  const note = localizedFromDraft(draft.portionsNote ?? "", draft.portionsNoteEn ?? "");
  return {
    ...(portions.length > 0 ? { portions } : {}),
    ...(note ? { portionsNote: note } : {}),
  };
}

/** A comparable key for "did the portions change" (template-deviation diff). */
export function portionsSignature(
  portions: readonly { group: string; count: number }[] | null | undefined,
): string {
  return (portions ?? []).map((portion) => `${portion.group}:${portion.count}`).join("|");
}
