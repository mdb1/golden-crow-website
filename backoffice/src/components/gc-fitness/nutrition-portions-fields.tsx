"use client";

// nutrition-portions-fields.tsx
//
// The «Porciones» section of ONE meal (website#654) — shared by the library meal dialog,
// the template dialog and the assign form, so the three editors cannot drift apart:
// a list of rows (group select + count, step 0,5; a free label when the group is «Otro»),
// «+ Agregar porción», and the «Nota de equivalencias» textarea under it.
//
// Options and portions COEXIST and neither is required: an empty section posts nothing
// (see `mealPortionPayload` in `@/lib/gc-fitness/nutrition-portions`).

import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_PORTIONS_NOTE_LENGTH,
  MAX_PORTIONS_PER_MEAL,
  MAX_PORTION_GUIDE_LENGTH,
  NUTRITION_PORTION_GROUPS,
  portionGroupLabel,
  type NutritionPortionGroup,
  type PortionDraft,
} from "@/lib/gc-fitness/nutrition-portions";

let seq = 0;
function nextPortionKey(): string {
  seq += 1;
  return `portion-ui-${seq}`;
}

export interface PortionFieldsValue {
  portions?: PortionDraft[];
  portionsNote?: string;
  portionsNoteEn?: string;
}

export function NutritionPortionsFields({
  value,
  onChange,
  showTranslation,
  testIdPrefix,
}: {
  value: PortionFieldsValue;
  onChange: (patch: PortionFieldsValue) => void;
  showTranslation: boolean;
  /** Stable per meal, e.g. `nutrition-meal` or `nutrition-template-meal-0`. */
  testIdPrefix: string;
}) {
  const t = useTranslations("nutritionPortions");
  const locale = useLocale();
  const portions = value.portions ?? [];

  const patchRow = (key: string, patch: Partial<PortionDraft>) =>
    onChange({
      portions: portions.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    });

  return (
    <div className="flex flex-col gap-2" data-testid={`${testIdPrefix}-portions`}>
      <div className="flex items-center justify-between gap-2">
        <Label>{t("portions")}</Label>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={portions.length >= MAX_PORTIONS_PER_MEAL}
          data-testid={`${testIdPrefix}-add-portion`}
          onClick={() =>
            onChange({
              portions: [
                ...portions,
                { key: nextPortionKey(), group: "protein", count: "1", label: "", labelEn: "" },
              ],
            })
          }
        >
          {t("addPortion")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("portionsHelp")}</p>

      {portions.map((row, index) => (
        <div
          key={row.key}
          className="flex flex-wrap items-end gap-2"
          data-testid={`${testIdPrefix}-portion-${index}`}
        >
          <Input
            className="w-20"
            // Text + decimal keyboard, not type="number": a coach in es types «0,5», and
            // `parseDecimalInput` reads both separators (#451). Range/step are the schema's.
            inputMode="decimal"
            aria-label={t("count")}
            value={row.count}
            onChange={(event) => patchRow(row.key, { count: event.target.value })}
            data-testid={`${testIdPrefix}-portion-${index}-count`}
          />
          <Select
            value={row.group}
            onValueChange={(next) =>
              patchRow(row.key, { group: next as NutritionPortionGroup })
            }
          >
            <SelectTrigger
              className="w-40"
              aria-label={t("group")}
              data-testid={`${testIdPrefix}-portion-${index}-group`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NUTRITION_PORTION_GROUPS.map((group) => (
                <SelectItem key={group} value={group}>
                  {portionGroupLabel(group, locale)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {row.group === "other" ? (
            <div className="flex min-w-[10rem] flex-1 flex-col gap-1">
              <Input
                placeholder={t("otherLabelPlaceholder")}
                aria-label={t("otherLabel")}
                maxLength={60}
                value={row.label}
                onChange={(event) => patchRow(row.key, { label: event.target.value })}
                data-testid={`${testIdPrefix}-portion-${index}-label`}
              />
              {showTranslation ? (
                <Input
                  placeholder={t("englishSuffix")}
                  aria-label={`${t("otherLabel")} ${t("englishSuffix")}`}
                  maxLength={60}
                  value={row.labelEn}
                  onChange={(event) => patchRow(row.key, { labelEn: event.target.value })}
                />
              ) : null}
            </div>
          ) : null}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t("removePortion")}
            onClick={() =>
              onChange({ portions: portions.filter((item) => item.key !== row.key) })
            }
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}

      <Label htmlFor={`${testIdPrefix}-portions-note`} className="mt-1">
        {t("portionsNote")}
      </Label>
      <Textarea
        id={`${testIdPrefix}-portions-note`}
        rows={2}
        maxLength={MAX_PORTIONS_NOTE_LENGTH}
        placeholder={t("portionsNotePlaceholder")}
        value={value.portionsNote ?? ""}
        onChange={(event) => onChange({ portionsNote: event.target.value })}
        data-testid={`${testIdPrefix}-portions-note`}
      />
      {showTranslation ? (
        <Textarea
          rows={2}
          maxLength={MAX_PORTIONS_NOTE_LENGTH}
          aria-label={`${t("portionsNote")} ${t("englishSuffix")}`}
          placeholder={t("englishSuffix")}
          value={value.portionsNoteEn ?? ""}
          onChange={(event) => onChange({ portionsNoteEn: event.target.value })}
        />
      ) : null}
    </div>
  );
}

/** The plan/template-level «Guía de porciones» textarea. */
export function NutritionPortionGuideField({
  value,
  valueEn,
  onChange,
  onChangeEn,
  showTranslation,
  testId,
}: {
  value: string;
  valueEn: string;
  onChange: (next: string) => void;
  onChangeEn: (next: string) => void;
  showTranslation: boolean;
  testId: string;
}) {
  const t = useTranslations("nutritionPortions");
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={testId}>{t("portionGuide")}</Label>
      <p className="text-xs text-muted-foreground">{t("portionGuideHelp")}</p>
      <Textarea
        id={testId}
        rows={3}
        maxLength={MAX_PORTION_GUIDE_LENGTH}
        placeholder={t("portionGuidePlaceholder")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-testid={testId}
      />
      {showTranslation ? (
        <Textarea
          rows={3}
          maxLength={MAX_PORTION_GUIDE_LENGTH}
          aria-label={`${t("portionGuide")} ${t("englishSuffix")}`}
          placeholder={t("englishSuffix")}
          value={valueEn}
          onChange={(event) => onChangeEn(event.target.value)}
          data-testid={`${testId}-en`}
        />
      ) : null}
    </div>
  );
}
