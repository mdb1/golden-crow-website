// /gc-fitness/admin/billing — facturación mensual de coaches (golden-crow-website#586,
// épica #580).
//
// Server Component. `?month=YYYY-MM` (por defecto el último mes cerrado, el que
// factura el cron del 1.º) y `?coach=<uid>` para resaltar la fila (el link desde la
// ficha del CRM). Lee `coach_billing_months` del mes (`listBillingMonth`); los números
// son de la function `computeCoachBilling` de gc-fitness, acá sólo se marca el cobro.
//
// `?tab=coaches` (#650) cambia a «Cupos de coaches»: cuántos clientes puede tener cada
// coach (`coach_plans`), con el editor del cupo. `?coach=<uid>` resalta la fila ahí
// también (el link «Ver su cupo» de la ficha del CRM).

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/gc-fitness/page-header";
import { Button } from "@/components/ui/button";
import { getCurrentAdmin } from "@/lib/gc-fitness/auth-helpers";
import { listBillingMonth, type CoachBillingMonthResult } from "@/lib/gc-fitness/coach-billing-actions";
import { listCoachPlansForAdmin } from "@/lib/gc-fitness/coach-plans-actions";
import type { CoachPlanRow } from "@/lib/gc-fitness/coach-plans-model";
import { cn } from "@/lib/utils";
import {
  addMonths,
  billingMonthOf,
  canRecomputeMonth,
  monthLabel,
  parseBillingMonthParam,
} from "@/lib/gc-fitness/coach-billing-model";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";
import { getTrainerTimezone } from "@/lib/gc-fitness/trainer-timezone";

import { BillingTable } from "./_components/BillingTable";
import { CoachPlansTable } from "./_components/CoachPlansTable";
import { ExportBillingCsvButton } from "./_components/ExportBillingCsvButton";
import { RecomputeButton } from "./_components/RecomputeButton";

export const generateMetadata = () => sectionMetadata("adminPanel");

export const dynamic = "force-dynamic";
// «Recalcular mes» espera al callable (recorre los logs del mes): más que el default.
// 60 s como `/api/gc-fitness/admin/health-digest` (lo que ya despliega en este plan).
export const maxDuration = 60;

const ROUTE = "/gc-fitness/admin/billing";

export default async function CoachBillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    await getCurrentAdmin();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    throw err;
  }

  const sp = await searchParams;
  const now = new Date();
  const month = parseBillingMonthParam(sp.month, now);
  const currentMonth = billingMonthOf(now);
  const highlightCoach = typeof sp.coach === "string" && sp.coach.length > 0 ? sp.coach : null;
  const t = await getTranslations("billingAdmin");
  const tc = await getTranslations("admin.common");
  const locale = await getLocale();
  const timeZone = await getTrainerTimezone();
  const monthName = monthLabel(month, locale);
  const op = typeof sp.op === "string" ? sp.op : null;
  const actionMessage = op && sp.ok === "1" ? tc("actionCompleted", { op }) : null;
  const tab: "billing" | "coaches" = sp.tab === "coaches" ? "coaches" : "billing";

  const tabs = (
    <nav className="flex gap-2" aria-label={t("tabs.label")} data-testid="billing-tabs">
      {(["billing", "coaches"] as const).map((key) => (
        <Link
          key={key}
          href={key === "coaches" ? `${ROUTE}?tab=coaches` : `${ROUTE}?month=${month}`}
          aria-current={tab === key ? "page" : undefined}
          data-testid={`billing-tab-${key}`}
          className={cn(
            "rounded-full border px-4 py-1.5 text-sm font-medium",
            tab === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
          )}
        >
          {key === "coaches" ? t("tabs.coaches") : t("tabs.billing")}
        </Link>
      ))}
    </nav>
  );

  if (tab === "coaches") {
    let plans: CoachPlanRow[] | null = null;
    let plansError: string | null = null;
    try {
      plans = await listCoachPlansForAdmin();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message === "Forbidden") redirect("/gc-fitness/forbidden");
      plansError = message.slice(0, 300);
    }
    return (
      <div className="gc-page flex flex-col gap-6">
        <PageHeader title={t("coaches.title")} subtitle={t("coaches.description")} />
        <Button asChild variant="outline" size="sm" className="self-start rounded-full">
          <Link href="/gc-fitness/admin">
            <ArrowLeft className="h-4 w-4" />
            {tc("backToAdmin")}
          </Link>
        </Button>
        {tabs}
        {actionMessage ? (
          <div className="rounded-2xl border border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] px-4 py-3 text-sm text-[color:var(--badge-success-fg)]">
            {actionMessage}
          </div>
        ) : null}
        {plansError ? (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {t("coaches.loadError", { error: plansError })}
          </div>
        ) : null}
        {plans ? <CoachPlansTable rows={plans} timeZone={timeZone} highlightCoach={highlightCoach} /> : null}
      </div>
    );
  }

  let data: CoachBillingMonthResult | null = null;
  let loadError: string | null = null;
  try {
    data = await listBillingMonth(month);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    loadError = message.slice(0, 300);
  }

  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  const hasNext = next <= currentMonth;
  const canRecompute = canRecomputeMonth(month, now);

  return (
    <div className="gc-page flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          data && data.rows.length > 0 ? (
            <>
              <ExportBillingCsvButton month={month} />
              {canRecompute ? <RecomputeButton month={month} monthName={monthName} variant="recompute" /> : null}
            </>
          ) : null
        }
      />

      <Button asChild variant="outline" size="sm" className="self-start rounded-full">
        <Link href="/gc-fitness/admin">
          <ArrowLeft className="h-4 w-4" />
          {tc("backToAdmin")}
        </Link>
      </Button>

      {tabs}

      {/* Mes: anterior / actual / siguiente (nunca uno futuro: el callable lo rechaza). */}
      <nav className="flex items-center gap-2" aria-label={t("month.label")} data-testid="billing-month-nav">
        <Button asChild variant="outline" size="icon" className="rounded-full" aria-label={t("month.previous")}>
          <Link href={`${ROUTE}?month=${prev}`} data-testid="billing-month-prev">
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </Button>
        <span className="min-w-[10rem] text-center text-base font-semibold capitalize" data-testid="billing-month">
          {monthName}
        </span>
        {hasNext ? (
          <Button asChild variant="outline" size="icon" className="rounded-full" aria-label={t("month.next")}>
            <Link href={`${ROUTE}?month=${next}`} data-testid="billing-month-next">
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="icon" className="rounded-full" aria-label={t("month.next")} disabled>
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </nav>

      {month === currentMonth ? (
        <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">{t("partial")}</div>
      ) : null}

      {actionMessage ? (
        <div className="rounded-2xl border border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] px-4 py-3 text-sm text-[color:var(--badge-success-fg)]">
          {actionMessage}
        </div>
      ) : null}

      {loadError ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {t("loadError", { error: loadError })}
        </div>
      ) : null}

      {data ? (
        <BillingTable
          month={month}
          monthName={monthName}
          rows={data.rows}
          totals={data.totals}
          timeZone={timeZone}
          highlightCoach={highlightCoach}
          canRecompute={canRecompute}
        />
      ) : null}
    </div>
  );
}
