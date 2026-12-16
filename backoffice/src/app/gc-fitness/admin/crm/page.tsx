// /gc-fitness/admin/crm — el CRM de coaches (golden-crow-website#584, épica #580).
//
// Server Component: los filtros viajan en la URL (`?status=…&owner=…&source=…&city=…
// &due=1&q=…`, ver `parseCoachCrmFilters`) y la lista sale de UNA query
// (`listCoachCrmLeads`, ventana de 500 docs filtrada en memoria). El embudo de
// arriba cuenta SIN filtrar; cada chip es un link que fija `status`.

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Plus, Upload } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { FormSelect } from "@/components/gc-fitness/form-select";
import { PageHeader } from "@/components/gc-fitness/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { resolveCoachCrmSenderName } from "@/lib/gc-fitness/coach-crm-sender";
import { getCurrentAdmin, type CurrentAdmin } from "@/lib/gc-fitness/auth-helpers";
import { listCoachCrmLeads, type CoachCrmListResult } from "@/lib/gc-fitness/coach-crm-actions";
import {
  COACH_CRM_EXIT_STATUSES,
  COACH_CRM_FUNNEL_STATUSES,
  COACH_CRM_SOURCES,
  coachCrmFiltersToQuery,
  isFollowUpDue,
  parseCoachCrmFilters,
  type CoachCrmStatus,
} from "@/lib/gc-fitness/coach-crm-model";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";
import { getTrainerTimezone } from "@/lib/gc-fitness/trainer-timezone";
import { cn } from "@/lib/utils";

import { ContactLeadDialog } from "./_components/ContactLeadDialog";
import { ExportCsvButton } from "./_components/ExportCsvButton";
import { crmDay, crmUsd } from "./_components/crm-format";
import { SourceLabel, StatusBadge } from "./_components/CrmBadges";
import { sourceLabel, statusClass, statusLabel } from "./_components/crm-labels";

export const generateMetadata = () => sectionMetadata("adminPanel");

export const dynamic = "force-dynamic";

const ROUTE = "/gc-fitness/admin/crm";

export default async function CoachCrmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let admin: CurrentAdmin;
  try {
    admin = await getCurrentAdmin();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    throw err;
  }

  const sp = await searchParams;
  const senderName = await resolveCoachCrmSenderName(admin);
  const filters = parseCoachCrmFilters(sp);
  const timeZone = await getTrainerTimezone();
  const t = await getTranslations("crmAdmin");
  const tc = await getTranslations("admin.common");
  const locale = await getLocale();
  const op = typeof sp.op === "string" ? sp.op : null;
  const actionMessage = op && sp.ok === "1" ? tc("actionCompleted", { op }) : null;

  let data: CoachCrmListResult | null = null;
  let loadError: string | null = null;
  try {
    data = await listCoachCrmLeads(filters, timeZone);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    loadError = message.slice(0, 300);
  }

  const chipHref = (status: CoachCrmStatus | null) =>
    `${ROUTE}?${coachCrmFiltersToQuery({ ...filters, status: status ? [status] : [] })}`;
  const activeStatus = filters.status.length === 1 ? filters.status[0] : null;
  const totalLeads = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;
  const fmt = new Intl.NumberFormat(locale);
  const todayCivil = data?.todayCivil ?? "";

  const sourceOptions = [
    { value: "", label: t("filters.anySource") },
    ...COACH_CRM_SOURCES.map((s) => ({ value: s, label: sourceLabel(t, s) })),
  ];
  const ownerOptions = [
    { value: "", label: t("filters.anyOwner") },
    ...(data?.owners ?? []).map((o) => ({ value: o, label: o })),
  ];
  const cityOptions = [
    { value: "", label: t("filters.anyCity") },
    ...(data?.cities ?? []).map((c) => ({ value: c, label: c })),
  ];

  return (
    <div className="gc-page flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            <ExportCsvButton filters={filters} timeZone={timeZone} />
            <Button asChild variant="outline" size="sm" className="rounded-full">
              <Link href={`${ROUTE}/importar`}>
                <Upload className="h-4 w-4" aria-hidden />
                {t("list.import")}
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-full">
              <Link href={`${ROUTE}/nuevo`} data-testid="crm-new">
                <Plus className="h-4 w-4" aria-hidden />
                {t("list.new")}
              </Link>
            </Button>
          </>
        }
      />

      <Button asChild variant="outline" size="sm" className="self-start rounded-full">
        <Link href="/gc-fitness/admin">
          <ArrowLeft className="h-4 w-4" />
          {tc("backToAdmin")}
        </Link>
      </Button>

      {actionMessage ? (
        <div className="rounded-2xl border border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] px-4 py-3 text-sm text-[color:var(--badge-success-fg)]">
          {actionMessage}
        </div>
      ) : null}

      {loadError ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {t("list.loadError", { error: loadError })}
        </div>
      ) : null}

      {data ? (
        <>
          {/* Embudo */}
          <section className="flex flex-wrap items-center gap-2" aria-label={t("funnel.label")} data-testid="crm-funnel">
            <Link
              href={chipHref(null)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                filters.status.length === 0 ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
              )}
            >
              {t("funnel.all", { count: totalLeads })}
            </Link>
            {COACH_CRM_FUNNEL_STATUSES.map((status) => (
              <Link
                key={status}
                href={chipHref(status)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors",
                  statusClass(status),
                  activeStatus === status ? "ring-foreground" : "ring-transparent hover:ring-border",
                )}
                data-testid={`crm-funnel-${status}`}
              >
                {statusLabel(t, status)} · {fmt.format(data.counts[status])}
              </Link>
            ))}
            <span className="mx-1 h-4 w-px bg-border" aria-hidden />
            {COACH_CRM_EXIT_STATUSES.map((status) => (
              <Link
                key={status}
                href={chipHref(status)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs ring-1 ring-inset transition-colors",
                  statusClass(status),
                  activeStatus === status ? "ring-foreground" : "ring-transparent hover:ring-border",
                )}
              >
                {statusLabel(t, status)} · {fmt.format(data.counts[status])}
              </Link>
            ))}
          </section>

          {/* Filtros */}
          <Card>
            <CardContent className="py-4">
              <form method="get" action={ROUTE} className="flex flex-wrap items-end gap-3" data-testid="crm-filters">
                {filters.status.length > 0 ? <input type="hidden" name="status" value={filters.status.join(",")} /> : null}
                <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs text-muted-foreground">
                  {t("filters.search")}
                  <Input name="q" defaultValue={filters.q} placeholder={t("filters.searchPlaceholder")} aria-label={t("filters.search")} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  {t("filters.owner")}
                  <FormSelect name="owner" options={ownerOptions} defaultValue={filters.owner ?? ""} aria-label={t("filters.owner")} className="min-w-[180px]" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  {t("filters.source")}
                  <FormSelect name="source" options={sourceOptions} defaultValue={filters.source ?? ""} aria-label={t("filters.source")} className="min-w-[150px]" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  {t("filters.city")}
                  <FormSelect name="city" options={cityOptions} defaultValue={filters.city ?? ""} aria-label={t("filters.city")} className="min-w-[150px]" />
                </label>
                <label className="flex h-10 items-center gap-2 text-sm">
                  <input type="checkbox" name="due" value="1" defaultChecked={filters.dueToday} className="size-4 accent-primary" data-testid="crm-due-today" />
                  {t("filters.dueToday")}
                </label>
                <Button type="submit" size="sm" className="rounded-full">
                  {t("filters.apply")}
                </Button>
                <Button asChild variant="ghost" size="sm" className="rounded-full">
                  <Link href={ROUTE}>{t("filters.clear")}</Link>
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground" data-testid="crm-count">
            {data.total === data.leads.length
              ? t("list.count", { count: data.total })
              : t("list.countTruncated", { shown: data.leads.length, total: data.total })}
            {data.truncated ? ` ${t("list.windowTruncated")}` : ""}
          </p>

          {/* Tabla */}
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("columns.lead")}</TableHead>
                      <TableHead>{t("columns.city")}</TableHead>
                      <TableHead>{t("columns.source")}</TableHead>
                      <TableHead className="text-right">{t("columns.clients")}</TableHead>
                      <TableHead className="text-right">{t("columns.estimated")}</TableHead>
                      <TableHead>{tc("status")}</TableHead>
                      <TableHead>{t("columns.owner")}</TableHead>
                      <TableHead>{t("columns.nextFollowUp")}</TableHead>
                      <TableHead>{t("columns.lastContact")}</TableHead>
                      <TableHead className="w-0">
                        <span className="sr-only">{t("contact.button")}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.leads.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="py-10 text-center text-sm text-muted-foreground" data-testid="crm-empty">
                          {totalLeads === 0 ? t("list.emptyAll") : t("list.emptyFiltered")}
                        </TableCell>
                      </TableRow>
                    ) : (
                      data.leads.map((lead) => {
                        const due = isFollowUpDue(lead, todayCivil, timeZone) && lead.status !== "activo";
                        return (
                          <TableRow key={lead.id} data-testid={`crm-row-${lead.id}`}>
                            <TableCell>
                              <Link href={`${ROUTE}/${lead.id}`} className="font-medium underline-offset-2 hover:underline">
                                {lead.name}
                              </Link>
                              {lead.brand ? <div className="text-xs text-muted-foreground">{lead.brand}</div> : null}
                              {lead.instagram ? <div className="text-xs text-muted-foreground">@{lead.instagram}</div> : null}
                            </TableCell>
                            <TableCell className="text-sm">
                              {lead.city ?? "—"}
                              {lead.country ? <div className="text-xs text-muted-foreground">{lead.country}</div> : null}
                            </TableCell>
                            <TableCell className="text-sm">
                              <SourceLabel source={lead.source} />
                            </TableCell>
                            <TableCell className="text-right text-sm tabular-nums">{lead.clientsEstimate ?? "—"}</TableCell>
                            <TableCell className="text-right text-sm tabular-nums">{crmUsd(lead.estimatedMonthlyUsd)}</TableCell>
                            <TableCell>
                              <StatusBadge status={lead.status} />
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">{lead.owner || "—"}</TableCell>
                            <TableCell className={cn("text-sm tabular-nums", due && "font-semibold text-destructive")}>
                              {crmDay(lead.nextFollowUpAtISO, timeZone)}
                            </TableCell>
                            <TableCell className="text-sm tabular-nums text-muted-foreground">{crmDay(lead.lastContactAtISO, timeZone)}</TableCell>
                            <TableCell className="text-right">
                              <ContactLeadDialog lead={lead} sender={senderName} />
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
