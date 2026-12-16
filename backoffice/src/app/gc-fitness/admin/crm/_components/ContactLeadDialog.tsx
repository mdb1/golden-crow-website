"use client";

// ContactLeadDialog.tsx — el botón «Contactar» del CRM de coaches y su diálogo
// «Qué hacer con este lead» (#584). Pedido del dueño: tocar y que diga qué mensaje
// mandar y por dónde.
//
// La decisión (canal, idioma, mensaje, link) es `recommendCoachCrmContact`, pura y
// probada; acá sólo se muestra. El mensaje es editable: el link de WhatsApp / mailto se
// arma con lo que quede en el campo, así personalizar la primera línea no obliga a
// copiar y pegar. «Marcar como contactado» llama a `logContactInlineAction` (no navega:
// desde la lista, el redirect a la ficha sacaría al admin de la lista) y refresca.

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2, Copy, ExternalLink, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  coachCrmContactMessageText,
  recommendCoachCrmContact,
  type CoachCrmContactChannel,
  type CoachCrmContactLead,
  type CoachCrmContactOption,
} from "@/lib/gc-fitness/coach-crm-contact-plan";
import { COACH_CRM_CHANNELS, type CoachCrmChannel } from "@/lib/gc-fitness/coach-crm-model";
import { mailtoUrl, whatsappUrl } from "@/lib/gc-fitness/coach-crm-templates";
import { cn } from "@/lib/utils";

import { logContactInlineAction } from "../actions";
import { channelLabel, type CrmTranslator } from "./crm-labels";

export interface ContactLeadDialogLead extends CoachCrmContactLead {
  id: string;
  notes: string;
}

function contactChannelLabel(t: CrmTranslator, channel: CoachCrmContactChannel): string {
  switch (channel) {
    case "whatsapp":
      return t("contact.channel.whatsapp");
    case "instagram":
      return t("contact.channel.instagram");
    case "email":
      return t("contact.channel.email");
    case "website":
      return t("contact.channel.website");
  }
}

function viaLabel(t: CrmTranslator, option: CoachCrmContactOption): string {
  switch (option.channel) {
    case "whatsapp":
      return t("contact.via.whatsapp", { target: option.target });
    case "instagram":
      return t("contact.via.instagram", { target: option.target });
    case "email":
      return t("contact.via.email", { target: option.target });
    case "website":
      return t("contact.via.website", { target: option.target });
  }
}

function openLabel(t: CrmTranslator, channel: CoachCrmContactChannel): string {
  switch (channel) {
    case "whatsapp":
      return t("contact.open.whatsapp");
    case "instagram":
      return t("contact.open.instagram");
    case "email":
      return t("contact.open.email");
    case "website":
      return t("contact.open.website");
  }
}

export function ContactLeadDialog({
  lead,
  sender,
  variant = "row",
}: {
  lead: ContactLeadDialogLead;
  /** Quién firma: el nombre ya resuelto en el server (`resolveCoachCrmSenderName`). */
  sender: string;
  /** `row`: botón chico al final de la fila de la lista; `header`: botón principal de la ficha. */
  variant?: "row" | "header";
}) {
  const t = useTranslations("crmAdmin");
  const router = useRouter();
  const plan = useMemo(() => recommendCoachCrmContact(lead, sender), [lead, sender]);
  const options = useMemo(
    () => (plan.primary ? [plan.primary, ...plan.alternatives] : []),
    [plan],
  );

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<CoachCrmContactChannel | null>(plan.channel);
  const option = options.find((o) => o.channel === selected) ?? plan.primary;
  const message = option?.message ?? plan.message;

  // Borradores editables; se reinician al cambiar de canal o al reabrir.
  const [draftText, setDraftText] = useState(message.kind === "text" ? message.text : "");
  const [draftSubject, setDraftSubject] = useState(message.kind === "email" ? message.subject : "");
  const [draftBody, setDraftBody] = useState(message.kind === "email" ? message.body : "");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  function resetDrafts(next: CoachCrmContactOption | null) {
    const m = next?.message ?? plan.message;
    setDraftText(m.kind === "text" ? m.text : "");
    setDraftSubject(m.kind === "email" ? m.subject : "");
    setDraftBody(m.kind === "email" ? m.body : "");
    setCopyState("idle");
  }

  function choose(channel: CoachCrmContactChannel) {
    setSelected(channel);
    resetDrafts(options.find((o) => o.channel === channel) ?? null);
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setSelected(plan.channel);
      resetDrafts(plan.primary);
      setError(null);
      setDone(false);
    }
  }

  const currentMessage =
    message.kind === "email"
      ? { kind: "email" as const, subject: draftSubject, body: draftBody }
      : { kind: "text" as const, text: draftText };

  let openUrl: string | null = option?.url ?? null;
  if (option?.channel === "whatsapp" && lead.whatsapp) openUrl = whatsappUrl(lead.whatsapp, draftText);
  if (option?.channel === "email" && lead.email) openUrl = mailtoUrl(lead.email, { subject: draftSubject, body: draftBody });

  async function copy() {
    try {
      await navigator.clipboard.writeText(coachCrmContactMessageText(currentMessage, plan.locale));
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  function mark(channel: CoachCrmChannel) {
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", lead.id);
      fd.set("channel", channel);
      const result = await logContactInlineAction(fd);
      if (result.ok) {
        setDone(true);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  const others = options.filter((o) => o.channel !== option?.channel);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {variant === "header" ? (
          <Button size="sm" className="rounded-full" data-testid={`crm-contact-${lead.id}`}>
            <Send className="h-4 w-4" aria-hidden />
            {t("contact.button")}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="h-7 rounded-full px-2.5 text-xs"
            aria-label={t("contact.buttonAria", { name: lead.name })}
            data-testid={`crm-contact-${lead.id}`}
          >
            <Send className="h-3.5 w-3.5" aria-hidden />
            {t("contact.button")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="crm-contact-dialog">
        <DialogHeader>
          <DialogTitle>{t("contact.title")}</DialogTitle>
          <DialogDescription>{t("contact.description", { name: lead.name })}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 text-sm">
          {/* Canal */}
          {option ? (
            <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3" data-testid="crm-contact-recommended">
              {option.channel === plan.channel ? (
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("contact.recommended")}</p>
              ) : null}
              <p className="font-medium" data-testid="crm-contact-via">
                {viaLabel(t, option)}
              </p>
              {option.channel === "instagram" ? (
                <p className="mt-1 text-xs text-muted-foreground">{t("contact.instagramHint")}</p>
              ) : null}
              {option.channel === "website" ? (
                <p className="mt-1 text-xs text-muted-foreground">{t("contact.websiteHint")}</p>
              ) : null}
            </div>
          ) : (
            <p className="rounded-2xl border border-border bg-muted/40 px-4 py-3" data-testid="crm-contact-none">
              {t("contact.none")}
            </p>
          )}

          {others.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2" data-testid="crm-contact-alternatives">
              <span className="text-xs text-muted-foreground">{t("contact.alternatives")}</span>
              {others.map((o) => (
                <Button
                  key={o.channel}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-full px-2.5 text-xs"
                  onClick={() => choose(o.channel)}
                  data-testid={`crm-contact-alt-${o.channel}`}
                >
                  {contactChannelLabel(t, o.channel)}
                </Button>
              ))}
            </div>
          ) : null}

          {/* Nota del lead */}
          {lead.notes.trim() ? (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-muted-foreground">
                {t("contact.notes")} · {t("contact.notesHint")}
              </p>
              <p className="whitespace-pre-wrap rounded-xl bg-muted/40 px-3 py-2 text-sm" data-testid="crm-contact-notes">
                {lead.notes}
              </p>
            </div>
          ) : null}

          {/* Mensaje */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{t("contact.message")}</p>
              <p className="text-xs text-muted-foreground" data-testid="crm-contact-locale">
                {plan.locale === "en" ? t("contact.localeEn", { country: lead.country ?? "" }) : t("contact.localeEs")}
              </p>
            </div>
            {message.kind === "email" ? (
              <>
                <Input
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  aria-label={t("contact.subject")}
                  data-testid="crm-contact-subject"
                />
                <Textarea
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  rows={12}
                  aria-label={t("contact.message")}
                  data-testid="crm-contact-message"
                />
              </>
            ) : (
              <Textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                rows={9}
                aria-label={t("contact.message")}
                data-testid="crm-contact-message"
              />
            )}
            <p className="text-xs text-muted-foreground">{t("contact.messageHint")}</p>
          </div>

          {/* Acciones */}
          <div className="flex flex-wrap items-center gap-2">
            {option && openUrl ? (
              <Button
                asChild
                size="sm"
                className={cn(
                  "rounded-full",
                  option.channel === "whatsapp" && "bg-emerald-600 text-white hover:bg-emerald-700",
                )}
              >
                <a
                  href={openUrl}
                  target={option.channel === "email" ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  data-testid="crm-contact-open"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden />
                  {openLabel(t, option.channel)}
                </a>
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={copy} data-testid="crm-contact-copy">
              {copyState === "copied" ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copyState === "copied" ? t("contact.copied") : t("contact.copy")}
            </Button>
          </div>
          {copyState === "failed" ? (
            <p role="alert" className="text-xs text-destructive">
              {t("contact.copyFailed")}
            </p>
          ) : null}

          {/* Registrar */}
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            {done ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300" data-testid="crm-contact-done">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                {t("contact.marked")}
              </p>
            ) : option?.logChannel ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="self-start rounded-full"
                disabled={pending}
                onClick={() => mark(option.logChannel as CoachCrmChannel)}
                data-testid="crm-contact-mark"
              >
                {pending ? t("contact.marking") : t("contact.markContacted")}
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-2" data-testid="crm-contact-mark-via">
                <span className="text-xs text-muted-foreground">{t("contact.markContactedVia")}</span>
                {COACH_CRM_CHANNELS.map((channel) => (
                  <Button
                    key={channel}
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 rounded-full px-2.5 text-xs"
                    disabled={pending}
                    onClick={() => mark(channel)}
                    data-testid={`crm-contact-mark-${channel}`}
                  >
                    {channelLabel(t, channel)}
                  </Button>
                ))}
              </div>
            )}
            {!done ? <p className="text-xs text-muted-foreground">{t("contact.markHint")}</p> : null}
            {error ? (
              <p role="alert" className="text-xs text-destructive">
                {t("contact.markFailed", { message: error })}
              </p>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
