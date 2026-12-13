"use client";

// LeadFormFields.tsx — los campos del alta y de la edición de un lead (#584).
// Un `<form>` lo envuelve (AdminActionForm); acá sólo inputs con `name` que el
// wrapper de actions.ts lee por FormData.

import { useTranslations } from "next-intl";

import { FormSelect } from "@/components/gc-fitness/form-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COACH_CRM_SOURCES, type CoachCrmLead } from "@/lib/gc-fitness/coach-crm-model";

import { sourceLabel } from "./crm-labels";
import { crmDateInputValue } from "./crm-format";

export function LeadFormFields({
  lead,
  defaultOwner,
  owners,
}: {
  lead?: CoachCrmLead | null;
  /** Email del admin que crea (el owner por defecto del alta). */
  defaultOwner: string;
  /** Owners ya usados, para sugerir (datalist). */
  owners: string[];
}) {
  const t = useTranslations("crmAdmin");
  const sourceOptions = COACH_CRM_SOURCES.map((s) => ({ value: s, label: sourceLabel(t, s) }));

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id="crm-name" label={t("fields.name")} required>
        <Input id="crm-name" name="name" required maxLength={120} defaultValue={lead?.name ?? ""} placeholder={t("fields.namePlaceholder")} />
      </Field>
      <Field id="crm-brand" label={t("fields.brand")}>
        <Input id="crm-brand" name="brand" maxLength={120} defaultValue={lead?.brand ?? ""} placeholder={t("fields.brandPlaceholder")} />
      </Field>
      <Field id="crm-city" label={t("fields.city")}>
        <Input id="crm-city" name="city" maxLength={80} defaultValue={lead?.city ?? ""} />
      </Field>
      <Field id="crm-country" label={t("fields.country")}>
        <Input id="crm-country" name="country" maxLength={80} defaultValue={lead?.country ?? ""} />
      </Field>
      <Field id="crm-instagram" label={t("fields.instagram")} hint={t("fields.instagramHint")}>
        <Input id="crm-instagram" name="instagram" defaultValue={lead?.instagram ?? ""} placeholder="@handle" />
      </Field>
      <Field id="crm-whatsapp" label={t("fields.whatsapp")} hint={t("fields.whatsappHint")}>
        <Input id="crm-whatsapp" name="whatsapp" inputMode="tel" defaultValue={lead?.whatsapp ?? ""} placeholder="+54 9 11 5555 5555" />
      </Field>
      <Field id="crm-email" label={t("fields.email")}>
        <Input id="crm-email" name="email" type="email" defaultValue={lead?.email ?? ""} placeholder="coach@email.com" />
      </Field>
      <Field id="crm-website" label={t("fields.website")}>
        <Input id="crm-website" name="website" inputMode="url" defaultValue={lead?.website ?? ""} placeholder="https://" />
      </Field>
      <Field id="crm-clients" label={t("fields.clientsEstimate")} hint={t("fields.clientsEstimateHint")}>
        <Input
          id="crm-clients"
          name="clientsEstimate"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          defaultValue={lead?.clientsEstimate ?? ""}
        />
      </Field>
      <Field id="crm-source" label={t("fields.source")}>
        <FormSelect
          id="crm-source"
          name="source"
          options={sourceOptions}
          defaultValue={lead?.source ?? "instagram"}
          aria-label={t("fields.source")}
          className="w-full"
        />
      </Field>
      <Field id="crm-owner" label={t("fields.owner")} hint={t("fields.ownerHint")}>
        <Input id="crm-owner" name="owner" type="email" list="crm-owner-options" defaultValue={lead?.owner ?? defaultOwner} />
        <datalist id="crm-owner-options">
          {owners.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </Field>
      <Field id="crm-follow-up" label={t("fields.nextFollowUp")}>
        <Input id="crm-follow-up" name="nextFollowUpOn" type="date" defaultValue={crmDateInputValue(lead?.nextFollowUpAtISO ?? null)} />
      </Field>
      <div className="sm:col-span-2">
        <Field id="crm-notes" label={t("fields.notes")} hint={t("fields.notesHint")}>
          <Textarea id="crm-notes" name="notes" rows={3} maxLength={4000} defaultValue={lead?.notes ?? ""} />
        </Field>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  required,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
        {required ? <span className="ml-0.5 text-destructive">*</span> : null}
      </Label>
      {children}
      {hint ? <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
