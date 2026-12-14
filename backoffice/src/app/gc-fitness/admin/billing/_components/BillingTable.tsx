"use client";

// BillingTable.tsx — la tabla del mes de `/gc-fitness/admin/billing` (#586): una fila
// por coach (clientes activos con el desglose por tramo, importe, estado, acciones de
// cobro con nota opcional), el pie con los totales y el estado vacío («el mes no se
// calculó» → cron del 1.º a las 06:00 de Buenos Aires + «Calcular ahora»).
//
// Componente cliente sólo por los `<form>` de AdminActionForm (#498) y para poder
// probarlo con RTL; los datos llegan ya leídos desde la página server.

import Link from "next/link";
import { useTranslations } from "next-intl";

import { AdminActionForm } from "@/app/gc-fitness/admin/_components/admin-action-form";
import { AdminSubmitButton } from "@/app/gc-fitness/admin/_components/admin-submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CoachBillingListRow, CoachBillingStatus, CoachBillingTotals } from "@/lib/gc-fitness/coach-billing-model";
import { cn } from "@/lib/utils";

import { crmDay, crmUsd } from "../../crm/_components/crm-format";
import { setBillingStatusAction } from "../actions";
import { RecomputeButton } from "./RecomputeButton";

const STATUS_CLASS: Record<CoachBillingStatus, string> = {
  pendiente: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  cobrado: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  exento: "bg-muted text-muted-foreground",
};

const SMALL_BUTTON = "h-8 rounded-full border border-border bg-background px-3 text-xs font-medium hover:bg-muted";
const PRIMARY_BUTTON = "h-8 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90";

export function BillingStatusBadge({ status }: { status: CoachBillingStatus }) {
  const t = useTranslations("billingAdmin");
  const label = status === "cobrado" ? t("status.cobrado") : status === "exento" ? t("status.exento") : t("status.pendiente");
  return (
    <Badge
      variant="secondary"
      className={cn("rounded-full border-0 px-2.5 py-0.5 text-xs font-medium", STATUS_CLASS[status])}
      data-testid={`billing-status-${status}`}
    >
      {label}
    </Badge>
  );
}

/** Qué verbos ofrece cada estado: de `pendiente` se cobra o se exime; de los otros dos se vuelve. */
function nextStatuses(status: CoachBillingStatus): CoachBillingStatus[] {
  return status === "pendiente" ? ["cobrado", "exento"] : ["pendiente"];
}

export function BillingTable({
  month,
  monthName,
  rows,
  totals,
  timeZone,
  highlightCoach = null,
  canRecompute,
}: {
  month: string;
  monthName: string;
  rows: CoachBillingListRow[];
  totals: CoachBillingTotals;
  timeZone: string;
  highlightCoach?: string | null;
  canRecompute: boolean;
}) {
  const t = useTranslations("billingAdmin");

  if (rows.length === 0) {
    return (
      <Card data-testid="billing-empty">
        <CardContent className="flex flex-col items-start gap-3 py-8">
          <h2 className="text-lg font-semibold">{t("empty.title", { month: monthName })}</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("empty.description")}</p>
          {canRecompute ? <RecomputeButton month={month} monthName={monthName} variant="now" /> : null}
        </CardContent>
      </Card>
    );
  }

  const verbLabel = (s: CoachBillingStatus) =>
    s === "cobrado" ? t("actions.markPaid") : s === "exento" ? t("actions.exempt") : t("actions.backToPending");

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.coach")}</TableHead>
                <TableHead className="text-right">{t("columns.activeClients")}</TableHead>
                <TableHead className="text-right">{t("columns.amount")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead>{t("columns.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.id}
                  id={`coach-${row.coachId}`}
                  data-testid={`billing-row-${row.coachId}`}
                  className={cn(highlightCoach === row.coachId && "bg-primary/5 ring-1 ring-inset ring-primary/40")}
                >
                  <TableCell>
                    <div className="font-medium">{row.coachName || row.coachEmail || t("unknownCoach")}</div>
                    {row.coachName && row.coachEmail ? <div className="text-xs text-muted-foreground">{row.coachEmail}</div> : null}
                    <Link
                      href={`/gc-fitness/admin/coaches/${encodeURIComponent(row.coachId)}`}
                      className="text-xs text-primary underline-offset-2 hover:underline"
                      data-testid={`billing-coach-link-${row.coachId}`}
                    >
                      {t("actions.openClients")}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div className="font-medium">{row.activeClients}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.freeClients === null || row.paidClients === null
                        ? "—"
                        : t("split", { free: row.freeClients, paid: row.paidClients })}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{crmUsd(row.amountUsd)}</TableCell>
                  <TableCell>
                    <BillingStatusBadge status={row.status} />
                    {row.status === "cobrado" && row.paidAtISO ? (
                      <div className="mt-1 text-xs text-muted-foreground">
                        {t("actions.paidOn", { date: crmDay(row.paidAtISO, timeZone) })}
                      </div>
                    ) : null}
                    {row.computedAtISO ? (
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {t("computedAt", { date: crmDay(row.computedAtISO, timeZone) })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <AdminActionForm action={setBillingStatusAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="month" value={month} />
                      <Input
                        name="note"
                        defaultValue={row.note ?? ""}
                        placeholder={t("actions.notePlaceholder")}
                        aria-label={t("actions.noteLabel")}
                        maxLength={500}
                        className="h-8 w-44 text-xs"
                      />
                      {nextStatuses(row.status).map((s) => (
                        <AdminSubmitButton
                          key={s}
                          name="status"
                          value={s}
                          idleLabel={verbLabel(s)}
                          pendingLabel={t("actions.saving")}
                          className={s === "cobrado" ? PRIMARY_BUTTON : SMALL_BUTTON}
                        />
                      ))}
                    </AdminActionForm>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow data-testid="billing-totals">
                <TableCell>
                  <div className="font-semibold">{t("totals.label")}</div>
                  <div className="text-xs text-muted-foreground">{t("totals.coaches", { count: totals.coaches })}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <div className="font-semibold" data-testid="billing-total-clients">
                    {totals.activeClients}
                  </div>
                  <div className="text-xs text-muted-foreground">{t("totals.activeClients")}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <div className="font-semibold" data-testid="billing-total-mrr">
                    {crmUsd(totals.mrrUsd)}
                  </div>
                  <div className="text-xs text-muted-foreground">{t("totals.mrr")}</div>
                </TableCell>
                <TableCell colSpan={2} className="text-xs">
                  <div data-testid="billing-total-cobrado">
                    {t("totals.cobrado")}: <span className="font-semibold tabular-nums">{crmUsd(totals.cobradoUsd)}</span>
                  </div>
                  <div data-testid="billing-total-pendiente">
                    {t("totals.pendiente")}: <span className="font-semibold tabular-nums">{crmUsd(totals.pendienteUsd)}</span>
                  </div>
                  {totals.exentoUsd > 0 ? (
                    <div data-testid="billing-total-exento">
                      {t("totals.exento")}: <span className="font-semibold tabular-nums">{crmUsd(totals.exentoUsd)}</span>
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
