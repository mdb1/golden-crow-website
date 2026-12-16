// /gc-fitness/admin/crm/[id] — la ficha de un lead (#584).
//
// Server Component. Cada verbo es un `<form>` por AdminActionForm (#498) contra
// `../actions.ts`; los accesos rápidos son links: `wa.me` y `mailto:` llevan la
// plantilla ya interpolada (`coach-crm-templates.ts`), Instagram y el sitio abren
// en otra pestaña.

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, AtSign, ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { AdminActionForm } from "@/app/gc-fitness/admin/_components/admin-action-form";
import { AdminSubmitButton } from "@/app/gc-fitness/admin/_components/admin-submit-button";
import { PageHeader } from "@/components/gc-fitness/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { resolveCoachCrmSenderName } from "@/lib/gc-fitness/coach-crm-sender";
import { getCurrentAdmin, type CurrentAdmin } from "@/lib/gc-fitness/auth-helpers";
import { getCoachCrmLead, listCoachCrmLeads } from "@/lib/gc-fitness/coach-crm-actions";
import {
  COACH_CRM_CHANNELS,
  COACH_CRM_EXIT_STATUSES,
  COACH_CRM_FUNNEL_STATUSES,
  EMPTY_COACH_CRM_FILTERS,
  canTransitionStatus,
  instagramUrl,
  isFollowUpDue,
} from "@/lib/gc-fitness/coach-crm-model";
import { recommendCoachCrmContact } from "@/lib/gc-fitness/coach-crm-contact-plan";
import type { CoachCrmLocale } from "@/lib/gc-fitness/coach-crm-templates";
import { civilDateToday } from "@/lib/gc-fitness/civil-date";
import { previousMonth } from "@/lib/gc-fitness/coach-billing-model";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";
import { getTrainerTimezone } from "@/lib/gc-fitness/trainer-timezone";
import { cn } from "@/lib/utils";

import {
  addNoteAction,
  convertToCoachAction,
  logContactAction,
  setFollowUpAction,
  setStatusAction,
  updateLeadAction,
} from "../actions";
import { ActivityTypeLabel, ChannelLabel, SourceLabel, StatusBadge } from "../_components/CrmBadges";
import { crmDateInputValue, crmDateTime, crmDay, crmUsd } from "../_components/crm-format";
import { channelLabel, statusClass, statusLabel } from "../_components/crm-labels";
import { ContactLeadDialog } from "../_components/ContactLeadDialog";
import { LeadFormFields } from "../_components/LeadFormFields";

export const generateMetadata = () => sectionMetadata("adminPanel");

export const dynamic = "force-dynamic";

const ROUTE = "/gc-fitness/admin/crm";

const SMALL_BUTTON =
  "h-8 rounded-full border border-border bg-background px-3 text-xs font-medium hover:bg-muted";

export default async function CoachCrmLeadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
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

  const { id } = await params;
  const senderName = await resolveCoachCrmSenderName(admin);
  const sp = await searchParams;
  const detail = await getCoachCrmLead(id);
  if (!detail) notFound();
  const { lead, activities } = detail;

  const timeZone = await getTrainerTimezone();
  const locale = (await getLocale()) === "es" ? "es" : ("en" as CoachCrmLocale);
  const t = await getTranslations("crmAdmin");
  const tb = await getTranslations("billingAdmin");
  const tc = await getTranslations("admin.common");
  const owners = await listCoachCrmLeads(EMPTY_COACH_CRM_FILTERS, timeZone)
    .then((r) => r.owners)
    .catch(() => [] as string[]);

  const op = typeof sp.op === "string" ? sp.op : null;
  const actionMessage = op && sp.ok === "1" ? tc("actionCompleted", { op }) : null;
  const today = civilDateToday(timeZone);
  const due = isFollowUpDue(lead, today, timeZone) && lead.status !== "activo";

  // Los accesos rápidos usan el mismo plan que el diálogo «Contactar»: el idioma sale
  // del país del lead (no de la pantalla del admin) y firma el nombre del admin.
  const contactPlan = recommendCoachCrmContact(lead, senderName);
  const contactOptions = contactPlan.primary ? [contactPlan.primary, ...contactPlan.alternatives] : [];
  const whatsappHref = contactOptions.find((o) => o.channel === "whatsapp")?.url ?? null;
  const mailHref = contactOptions.find((o) => o.channel === "email")?.url ?? null;

  return (
    <div className="gc-page flex flex-col gap-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {lead.name}
            <StatusBadge status={lead.status} className="text-sm" />
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {lead.brand ? <span>{lead.brand}</span> : null}
            {lead.city || lead.country ? <span>{[lead.city, lead.country].filter(Boolean).join(", ")}</span> : null}
            <span>
              {t("detail.sourceLine")} <SourceLabel source={lead.source} />
            </span>
            <span>
              {t("detail.ownerLine")} {lead.owner || "—"}
            </span>
          </span>
        }
        actions={
          <>
            <ContactLeadDialog lead={lead} sender={senderName} variant="header" />
            {whatsappHref ? (
              <Button asChild size="sm" className="rounded-full bg-emerald-600 text-white hover:bg-emerald-700">
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" data-testid="crm-whatsapp-link">
                  <MessageCircle className="h-4 w-4" aria-hidden />
                  {t("detail.whatsapp")}
                </a>
              </Button>
            ) : null}
            {mailHref ? (
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <a href={mailHref} data-testid="crm-mailto-link">
                  <Mail className="h-4 w-4" aria-hidden />
                  {t("detail.email")}
                </a>
              </Button>
            ) : null}
            {lead.instagram ? (
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <a href={instagramUrl(lead.instagram)} target="_blank" rel="noopener noreferrer" data-testid="crm-instagram-link">
                  <AtSign className="h-4 w-4" aria-hidden />{lead.instagram}
                </a>
              </Button>
            ) : null}
            {lead.website ? (
              <Button asChild variant="ghost" size="sm" className="rounded-full">
                <a href={lead.website} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" aria-hidden />
                  {t("detail.website")}
                </a>
              </Button>
            ) : null}
          </>
        }
      />

      <Button asChild variant="outline" size="sm" className="self-start rounded-full">
        <Link href={ROUTE}>
          <ArrowLeft className="h-4 w-4" />
          {t("backToList")}
        </Link>
      </Button>

      {actionMessage ? (
        <div className="rounded-2xl border border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] px-4 py-3 text-sm text-[color:var(--badge-success-fg)]">
          {actionMessage}
        </div>
      ) : null}

      {/* Resumen numérico */}
      <section className="grid gap-3 sm:grid-cols-4">
        <Stat label={t("fields.clientsEstimate")} value={lead.clientsEstimate === null ? "—" : String(lead.clientsEstimate)} />
        <Stat label={t("columns.estimated")} value={crmUsd(lead.estimatedMonthlyUsd)} hint={t("detail.pricingHint")} />
        <Stat
          label={t("columns.nextFollowUp")}
          value={crmDay(lead.nextFollowUpAtISO, timeZone)}
          className={due ? "text-destructive" : undefined}
          hint={due ? t("detail.dueBadge") : undefined}
        />
        <Stat label={t("columns.lastContact")} value={crmDay(lead.lastContactAtISO, timeZone)} />
      </section>

      <section className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-6">
          {/* Estado */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t("detail.statusTitle")}</CardTitle>
              <CardDescription>{t("detail.statusDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label={t("detail.statusTitle")} data-testid="crm-status-control">
                {[...COACH_CRM_FUNNEL_STATUSES, ...COACH_CRM_EXIT_STATUSES].map((status) => {
                  const current = status === lead.status;
                  const disabled = current || !canTransitionStatus(lead.status, status);
                  return (
                    <AdminActionForm key={status} action={setStatusAction}>
                      <input type="hidden" name="id" value={lead.id} />
                      <input type="hidden" name="status" value={status} />
                      <AdminSubmitButton
                        idleLabel={statusLabel(t, status)}
                        pendingLabel={statusLabel(t, status)}
                        disabled={disabled}
                        title={status === "activo" && !current ? t("detail.activoOnlyViaConvert") : undefined}
                        className={cn(
                          "h-8 rounded-full px-3 text-xs font-medium ring-1 ring-inset",
                          statusClass(status),
                          current ? "ring-foreground" : "ring-transparent hover:ring-border",
                        )}
                      />
                    </AdminActionForm>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Contacto + seguimiento */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t("detail.contactTitle")}</CardTitle>
                <CardDescription>{t("detail.contactDescription")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {COACH_CRM_CHANNELS.map((channel) => (
                  <AdminActionForm key={channel} action={logContactAction}>
                    <input type="hidden" name="id" value={lead.id} />
                    <input type="hidden" name="channel" value={channel} />
                    <AdminSubmitButton
                      idleLabel={channelLabel(t, channel)}
                      pendingLabel={t("detail.saving")}
                      className={SMALL_BUTTON}
                    />
                  </AdminActionForm>
                ))}
                <p className="basis-full text-xs text-muted-foreground">
                  <Phone className="mr-1 inline h-3 w-3" aria-hidden />
                  {t("detail.contactHint")}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t("detail.followUpTitle")}</CardTitle>
                <CardDescription>{t("detail.followUpDescription")}</CardDescription>
              </CardHeader>
              <CardContent>
                <AdminActionForm action={setFollowUpAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={lead.id} />
                  <Input
                    type="date"
                    name="nextFollowUpOn"
                    defaultValue={crmDateInputValue(lead.nextFollowUpAtISO)}
                    aria-label={t("columns.nextFollowUp")}
                    className="h-9 w-auto"
                    data-testid="crm-follow-up-date"
                  />
                  <AdminSubmitButton idleLabel={t("detail.followUpSave")} pendingLabel={t("detail.saving")} className={SMALL_BUTTON} />
                  {lead.nextFollowUpAtISO ? (
                    <AdminSubmitButton
                      idleLabel={t("detail.followUpClear")}
                      pendingLabel={t("detail.saving")}
                      name="clear"
                      value="1"
                      className="h-8 rounded-full px-3 text-xs text-muted-foreground hover:bg-muted"
                    />
                  ) : null}
                </AdminActionForm>
              </CardContent>
            </Card>
          </div>

          {/* Nota */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t("detail.noteTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <AdminActionForm action={addNoteAction} className="flex flex-col gap-2">
                <input type="hidden" name="id" value={lead.id} />
                <Textarea name="note" required rows={3} maxLength={4000} placeholder={t("detail.notePlaceholder")} aria-label={t("detail.noteTitle")} />
                <div className="flex justify-end">
                  <AdminSubmitButton idleLabel={t("detail.noteSubmit")} pendingLabel={t("detail.saving")} className={SMALL_BUTTON} />
                </div>
              </AdminActionForm>
            </CardContent>
          </Card>

          {/* Datos */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t("detail.editTitle")}</CardTitle>
              <CardDescription>{t("detail.editDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <AdminActionForm action={updateLeadAction} className="flex flex-col gap-5">
                <input type="hidden" name="id" value={lead.id} />
                <LeadFormFields lead={lead} defaultOwner={admin.email} owners={owners} />
                <div className="flex justify-end">
                  <AdminSubmitButton
                    idleLabel={t("detail.editSubmit")}
                    pendingLabel={t("detail.saving")}
                    className="h-10 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                  />
                </div>
              </AdminActionForm>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {/* Convertir */}
          <Card className={lead.status === "activo" ? "border-emerald-500/40" : undefined}>
            <CardHeader>
              <CardTitle className="text-lg">{t("convert.title")}</CardTitle>
              <CardDescription>{lead.status === "activo" ? t("convert.doneDescription") : t("convert.description")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {lead.status === "activo" ? (
                <p className="text-sm">
                  {lead.coachUid ? (
                    <span className="flex flex-wrap gap-x-4 gap-y-1">
                      <Link href={`/gc-fitness/admin/coaches/${lead.coachUid}`} className="underline underline-offset-2">
                        {t("convert.openCoach")}
                      </Link>
                      {/* #586 — su fila de facturación en el último mes cerrado. */}
                      <Link
                        href={`/gc-fitness/admin/billing?month=${previousMonth()}&coach=${encodeURIComponent(lead.coachUid)}#coach-${encodeURIComponent(lead.coachUid)}`}
                        className="underline underline-offset-2"
                        data-testid="crm-billing-link"
                      >
                        {tb("crmLink")}
                      </Link>
                      {/* #650 — su cupo de clientes (pestaña «Cupos de coaches»). */}
                      <Link
                        href={`/gc-fitness/admin/billing?tab=coaches&coach=${encodeURIComponent(lead.coachUid)}#plan-${encodeURIComponent(lead.coachUid)}`}
                        className="underline underline-offset-2"
                        data-testid="crm-plan-link"
                      >
                        {tb("crmPlanLink")}
                      </Link>
                    </span>
                  ) : (
                    t("convert.waitingLogin")
                  )}
                </p>
              ) : (
                <AdminActionForm
                  action={convertToCoachAction}
                  confirmMessage={lead.email ? t("convert.confirm", { email: lead.email }) : undefined}
                >
                  <input type="hidden" name="id" value={lead.id} />
                  <AdminSubmitButton
                    idleLabel={t("convert.submit")}
                    pendingLabel={t("convert.pending")}
                    disabled={!lead.email}
                    title={!lead.email ? t("convert.needsEmail") : undefined}
                    className="h-10 w-full rounded-full bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
                  />
                </AdminActionForm>
              )}
              {!lead.email && lead.status !== "activo" ? <p className="text-xs text-muted-foreground">{t("convert.needsEmail")}</p> : null}
            </CardContent>
          </Card>

          {/* Línea de tiempo */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t("timeline.title")}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {activities.length === 0 ? (
                <p className="px-6 pb-6 text-sm text-muted-foreground">{t("timeline.empty")}</p>
              ) : (
                <ol className="divide-y divide-border" data-testid="crm-timeline">
                  {activities.map((a) => (
                    <li key={a.id} className="flex flex-col gap-1 px-6 py-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          <ActivityTypeLabel type={a.type} />
                        </span>
                        {a.channel ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                            <ChannelLabel channel={a.channel} />
                          </span>
                        ) : null}
                        {a.fromStatus && a.toStatus ? (
                          <span className="text-xs text-muted-foreground">
                            {statusLabel(t, a.fromStatus)} → {statusLabel(t, a.toStatus)}
                          </span>
                        ) : a.toStatus ? (
                          <span className="text-xs text-muted-foreground">{statusLabel(t, a.toStatus)}</span>
                        ) : null}
                      </div>
                      {a.note ? <p className="whitespace-pre-wrap text-sm">{a.note}</p> : null}
                      <p className="text-xs text-muted-foreground">
                        {crmDateTime(a.createdAtISO, timeZone, locale)}
                        {a.createdByEmail ? ` · ${a.createdByEmail}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, hint, className }: { label: string; value: string; hint?: string; className?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", className)}>{value}</p>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
