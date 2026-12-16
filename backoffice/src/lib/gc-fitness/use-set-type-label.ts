"use client";

// use-set-type-label.ts
//
// Localized display names for the Hevy-style set types (common.setType in the
// next-intl catalogs). golden-crow-website#640 — replaces the Spanish-only
// SET_TYPE_LABELS_ES on the schedule surfaces so the English portal stops
// showing "Calentamiento" / "Al fallo". Keys are literal on purpose: the
// i18n-literal-keys test checks each one in both catalogs.

import { useTranslations } from "next-intl";

import type { SetType } from "@/lib/gc-fitness/set-type";

export function useSetTypeLabel(): (type: SetType) => string {
  const t = useTranslations("common.setType");
  return (type) => {
    switch (type) {
      case "warmup":
        return t("warmup");
      case "failure":
        return t("failure");
      case "dropset":
        return t("dropset");
      default:
        return t("normal");
    }
  };
}
