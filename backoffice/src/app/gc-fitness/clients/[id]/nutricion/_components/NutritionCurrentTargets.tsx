import { getLocale, getTranslations } from "next-intl/server";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCivilDateLabel } from "@/lib/gc-fitness/civil-date";
import type { NutritionPhase } from "@/lib/gc-fitness/nutrition-plan-form";
import { formatPortionsLine } from "@/lib/gc-fitness/nutrition-portions";
import type { LocalizedText } from "@/lib/gc-fitness/nutrition-schema";

import { MacroTiles } from "./MacroTiles";

/**
 * The targets in force TODAY, or the empty state.
 *
 * "Sin plan vigente" is a first-class state here, not an error and not a 0% — it is the
 * single thing a coach with twenty clients most needs to spot, and rendering it as a row
 * of zeros would read as a client who is failing rather than one nobody has assigned yet.
 */
export async function NutritionCurrentTargets({
  phase,
  todayCivil,
}: {
  phase: NutritionPhase | null;
  todayCivil: string;
}) {
  const t = await getTranslations("clients.detail.nutrition");

  if (!phase) {
    return (
      <Card data-testid="nutrition-no-current-plan">
        <CardHeader>
          <CardTitle className="text-base">{t("noCurrentPlan")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{t("noCurrentPlanHelp")}</p>
        </CardContent>
      </Card>
    );
  }

  const { plan } = phase;
  const locale = (await getLocale()) === "en" ? "en" : "es";
  const pick = (text: LocalizedText | null | undefined) =>
    text ? (locale === "en" ? text.en || text.es : text.es || text.en).trim() : "";
  // #654 — only the meals that carry portions or an equivalences note; the guide once.
  const portionMeals = [...plan.meals]
    .sort((a, b) => a.order - b.order)
    .map((meal) => ({
      key: meal.mealId,
      name: pick(meal.name),
      line: formatPortionsLine(meal.portions, locale),
      note: pick(meal.portionsNote),
    }))
    .filter((meal) => meal.line !== "" || meal.note !== "");
  const guide = pick(plan.portionGuide);
  const tp = await getTranslations("nutritionPortions");
  const until = plan.endsOn
    ? formatCivilDateLabel(plan.endsOn, { day: "numeric", month: "short" })
    : t("openEnded");

  return (
    <Card data-testid="nutrition-current-targets">
      <CardHeader className="flex flex-row items-baseline justify-between gap-3">
        <CardTitle className="text-base">{t("currentTargets")}</CardTitle>
        <span className="text-muted-foreground text-xs">
          {plan.name.es || plan.name.en} · {until}
        </span>
      </CardHeader>
      <CardContent>
        <MacroTiles
          targets={plan.targets}
          labels={{
            kcal: t("kcal"),
            protein: t("protein"),
            carbs: t("carbs"),
            fat: t("fat"),
            empty: t("noMacro"),
          }}
        />
        <p className="text-muted-foreground mt-3 text-xs">
          {t("mealsCount", { count: plan.meals.length })} · {todayCivil}
        </p>
        {portionMeals.length > 0 || guide ? (
          <div className="mt-4 flex flex-col gap-3 border-t pt-3" data-testid="nutrition-current-portions">
            <p className="text-sm font-medium">{tp("viewTitle")}</p>
            {portionMeals.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {portionMeals.map((meal) => (
                  <li key={meal.key} className="text-sm" data-testid={`nutrition-portions-${meal.key}`}>
                    <span className="font-medium">{meal.name}</span>
                    {meal.line ? <span className="text-muted-foreground"> — {meal.line}</span> : null}
                    {meal.note ? (
                      <p className="text-muted-foreground mt-0.5 text-xs whitespace-pre-line">
                        {meal.note}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {guide ? (
              <div data-testid="nutrition-portion-guide-view">
                <p className="text-xs font-medium">{tp("portionGuide")}</p>
                <p className="text-muted-foreground mt-0.5 text-xs whitespace-pre-line">{guide}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
