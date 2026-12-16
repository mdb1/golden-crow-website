// coach-crm-contact-plan.ts — «Qué hago con este lead» (CRM de coaches, #584).
//
// El dueño pidió un botón que le diga EXACTAMENTE qué mandar y por dónde. Esto es la
// decisión, pura y probada: dado un lead, qué canal conviene, en qué idioma, qué
// mensaje (ya interpolado con `coach-crm-templates.ts`) y qué link abre ese canal.
//
// Prioridad del canal: WhatsApp → DM de Instagram → Email → sitio web (buscá el
// contacto ahí) → nada. Los demás canales que el lead tenga quedan como alternativas,
// cada una con su propio mensaje y link, así el diálogo puede cambiar de canal sin
// volver a pensar.
//
// Idioma: inglés si el país es de habla inglesa (lista abajo), castellano si no — el
// idioma del LEAD, no el de la pantalla del admin.
//
// Instagram no permite precargar un DM: el link abre el perfil y el mensaje se copia.

import type { CoachCrmChannel, CoachCrmLead } from "./coach-crm-model";
import { instagramUrl } from "./coach-crm-model";
import {
  emailTemplate,
  mailtoUrl,
  whatsappTemplate,
  whatsappUrl,
  type CoachCrmLocale,
  type EmailTemplate,
} from "./coach-crm-templates";

export const COACH_CRM_CONTACT_CHANNELS = ["whatsapp", "instagram", "email", "website"] as const;
export type CoachCrmContactChannel = (typeof COACH_CRM_CONTACT_CHANNELS)[number];

export type CoachCrmContactMessage =
  | { kind: "text"; text: string }
  | { kind: "email"; subject: string; body: string };

export interface CoachCrmContactOption {
  channel: CoachCrmContactChannel;
  /** Lo que se muestra del destino: el número, el @handle, el mail o el sitio. */
  target: string;
  /** Link que abre el canal (con el mensaje precargado cuando el canal lo admite). */
  url: string;
  message: CoachCrmContactMessage;
  /** Canal con el que se registra el contacto; null para el sitio (se elige al marcar). */
  logChannel: CoachCrmChannel | null;
}

export interface CoachCrmContactPlan {
  /** `null` = el lead no tiene ningún dato de contacto. */
  channel: CoachCrmContactChannel | null;
  locale: CoachCrmLocale;
  /** La opción recomendada (null si no hay ninguna). */
  primary: CoachCrmContactOption | null;
  /** Los otros canales disponibles, en el mismo orden de prioridad. */
  alternatives: CoachCrmContactOption[];
  /** El mensaje recomendado (con canal `null` es el de WhatsApp, para tenerlo a mano). */
  message: CoachCrmContactMessage;
  url: string | null;
}

export type CoachCrmContactLead = Pick<
  CoachCrmLead,
  "name" | "brand" | "clientsEstimate" | "country" | "whatsapp" | "instagram" | "email" | "website"
>;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Países de habla inglesa (ya plegados: sin tildes, minúsculas, sin puntos). */
const ENGLISH_COUNTRIES = new Set([
  "estados unidos",
  "estados unidos de america",
  "eeuu",
  "eua",
  "usa",
  "us",
  "united states",
  "united states of america",
  "reino unido",
  "uk",
  "united kingdom",
  "gran bretana",
  "great britain",
  "inglaterra",
  "england",
  "escocia",
  "scotland",
  "canada",
  "australia",
  "irlanda",
  "ireland",
  "nueva zelanda",
  "new zealand",
]);

export function coachCrmLeadLocale(country: string | null | undefined): CoachCrmLocale {
  if (!country) return "es";
  return ENGLISH_COUNTRIES.has(fold(country)) ? "en" : "es";
}

/**
 * Quién firma: el admin llega como email (`manu.b@…`); el mensaje dice «Soy Manu de
 * Corvo», no «Soy manu.b@… de Corvo»; los dígitos se caen (`manuherrera8` → «Manuherrera»).
 * Un nombre sin `@` pasa tal cual. Las páginas prefieren el display name de Auth
 * (`resolveCoachCrmSenderName`); esto es el respaldo.
 */
export function coachCrmSenderName(sender: string | null | undefined): string | null {
  const s = sender?.trim();
  if (!s) return null;
  if (!s.includes("@")) return s;
  const first = s
    .split("@")[0]
    .split(/[._+-]+/)
    .map((part) => part.replace(/\d+/g, ""))
    .find((part) => /[a-z]/i.test(part));
  if (!first) return null;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

function textMessage(text: string): CoachCrmContactMessage {
  return { kind: "text", text };
}

function emailMessage(mail: EmailTemplate): CoachCrmContactMessage {
  return { kind: "email", subject: mail.subject, body: mail.body };
}

/** El texto listo para pegar: el del chat, o «Asunto: …» + cuerpo para un mail. */
export function coachCrmContactMessageText(message: CoachCrmContactMessage, locale: CoachCrmLocale): string {
  if (message.kind === "text") return message.text;
  return `${locale === "es" ? "Asunto" : "Subject"}: ${message.subject}\n\n${message.body}`;
}

export function recommendCoachCrmContact(
  lead: CoachCrmContactLead,
  sender?: string | null,
): CoachCrmContactPlan {
  const locale = coachCrmLeadLocale(lead.country);
  const vars = {
    name: lead.name,
    brand: lead.brand,
    clientsEstimate: lead.clientsEstimate,
    sender: coachCrmSenderName(sender),
  };
  const chat = whatsappTemplate(locale, vars);
  const mail = emailTemplate(locale, vars);

  const options: CoachCrmContactOption[] = [];
  if (lead.whatsapp) {
    options.push({
      channel: "whatsapp",
      target: lead.whatsapp,
      url: whatsappUrl(lead.whatsapp, chat),
      message: textMessage(chat),
      logChannel: "whatsapp",
    });
  }
  if (lead.instagram) {
    options.push({
      channel: "instagram",
      target: `@${lead.instagram}`,
      url: instagramUrl(lead.instagram),
      message: textMessage(chat),
      logChannel: "instagram",
    });
  }
  if (lead.email) {
    options.push({
      channel: "email",
      target: lead.email,
      url: mailtoUrl(lead.email, mail),
      message: emailMessage(mail),
      logChannel: "email",
    });
  }
  if (lead.website) {
    options.push({
      channel: "website",
      target: lead.website,
      url: lead.website,
      message: textMessage(chat),
      logChannel: null,
    });
  }

  // El sitio sólo se recomienda si no hay nada mejor; como alternativa siempre suma.
  const [primary = null, ...alternatives] = options;
  return {
    channel: primary?.channel ?? null,
    locale,
    primary,
    alternatives,
    message: primary?.message ?? textMessage(chat),
    url: primary?.url ?? null,
  };
}
