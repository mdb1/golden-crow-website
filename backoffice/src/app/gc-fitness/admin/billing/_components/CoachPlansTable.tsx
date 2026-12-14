"use client";

// CoachPlansTable.tsx — la pestaña «Cupos de coaches» de `/gc-fitness/admin/billing`
// (golden-crow-website#650): una fila por coach con los clientes vinculados hoy, las
// invitaciones pendientes, el cupo (o «por defecto», 3) y un editor en línea (número +
// nota + Guardar) que llama a `setCoachMaxClientsAction`.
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COACH_MAX_CLIENTS_LIMIT, COACH_PLAN_NOTE_MAX, type CoachPlanRow } from "@/lib/gc-fitness/coach-plans-model";
import { cn } from "@/lib/utils";

import { crmDay } from "../../crm/_components/crm-format";
import { setCoachMaxClientsAction } from "../actions";

const PRIMARY_BUTTON = "h-8 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90";

export function CoachPlansTable({
  rows,
  timeZone,
  highlightCoach = null,
}: {
  rows: CoachPlanRow[];
  timeZone: string;
  highlightCoach?: string | null;
}) {
  const t = useTranslations("billingAdmin.coaches");
  const tb = useTranslations("billingAdmin");

  if (rows.length === 0) {
    return (
      <Card data-testid="coach-plans-empty">
        <CardContent className="py-8 text-sm text-muted-foreground">{t("empty")}</CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.coach")}</TableHead>
                <TableHead className="text-right">{t("columns.linked")}</TableHead>
                <TableHead className="text-right">{t("columns.pending")}</TableHead>
                <TableHead className="text-right">{t("columns.cap")}</TableHead>
                <TableHead>{t("columns.edit")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.coachId}
                  id={`plan-${row.coachId}`}
                  data-testid={`coach-plan-row-${row.coachId}`}
                  className={cn(highlightCoach === row.coachId && "bg-primary/5 ring-2 ring-inset ring-primary/40")}
                >
                  <TableCell>
                    <div className="font-medium">{row.coachName || row.coachEmail || tb("unknownCoach")}</div>
                    {row.coachName && row.coachEmail ? <div className="text-xs text-muted-foreground">{row.coachEmail}</div> : null}
                    <Link
                      href={`/gc-fitness/admin/coaches/${encodeURIComponent(row.coachId)}`}
                      className="text-xs text-primary underline-offset-2 hover:underline"
                    >
                      {tb("actions.openClients")}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums" data-testid={`coach-plan-linked-${row.coachId}`}>
                    {row.linked}
                  </TableCell>
                  <TableCell className="text-right tabular-nums" data-testid={`coach-plan-pending-${row.coachId}`}>
                    {row.pending}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div className="font-medium" data-testid={`coach-plan-usage-${row.coachId}`}>
                      {t("usage", { used: row.used, max: row.max })}
                    </div>
                    <div className="mt-1 flex justify-end gap-1">
                      {row.hasPlan ? null : (
                        <Badge variant="secondary" className="rounded-full border-0 px-2 py-0 text-[11px]">
                          {t("default")}
                        </Badge>
                      )}
                      {row.atCap ? (
                        <Badge
                          variant="secondary"
                          className="rounded-full border-0 bg-amber-500/15 px-2 py-0 text-[11px] text-amber-700 dark:text-amber-300"
                          data-testid={`coach-plan-atcap-${row.coachId}`}
                        >
                          {t("atCap")}
                        </Badge>
                      ) : null}
                    </div>
                    {row.updatedAtISO ? (
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {t("updatedAt", { date: crmDay(row.updatedAtISO, timeZone) })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <AdminActionForm action={setCoachMaxClientsAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="coachId" value={row.coachId} />
                      <Input
                        name="maxClients"
                        type="number"
                        min={0}
                        max={COACH_MAX_CLIENTS_LIMIT}
                        step={1}
                        required
                        defaultValue={row.max}
                        aria-label={t("maxLabel")}
                        className="h-8 w-20 text-xs tabular-nums"
                      />
                      <Input
                        name="note"
                        defaultValue={row.note ?? ""}
                        placeholder={t("notePlaceholder")}
                        aria-label={t("noteLabel")}
                        maxLength={COACH_PLAN_NOTE_MAX}
                        className="h-8 w-44 text-xs"
                      />
                      <AdminSubmitButton idleLabel={t("save")} pendingLabel={t("saving")} className={PRIMARY_BUTTON} />
                    </AdminActionForm>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
