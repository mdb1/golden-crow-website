// coach-lead-form.ts — el formulario público «Quiero Corvo para mis clientes» del sitio
// (golden-crow-website#585, épica #580). Puro: el body que acepta
// `POST /api/gc-fitness/public/coach-lead`, su paso a `CoachCrmLeadInput` (reusa
// el zod del CRM, así que los normalizadores y el dedupe son los mismos que en el
// admin), el allowlist de orígenes, el rate limit en memoria y el mail interno.
// Nada de Firestore ni de red acá.

import { z } from "zod";

import { civilDateToday } from "./civil-date";
import { coachCrmLeadInputSchema, type CoachCrmLeadInput } from "./coach-crm-model";
import { escapeHtml } from "./email/invite-email";

// ─────────────────────────────────────────────────────────────────────────────
// Origen (CORS)
// ─────────────────────────────────────────────────────────────────────────────

/** El sitio Astro (GitHub Pages, apex + www) y su `astro dev`. Nada más llega con CORS. */
export const COACH_LEAD_ALLOWED_ORIGINS: readonly string[] = [
  "https://goldencrowvs.com",
  "https://www.goldencrowvs.com",
  "http://localhost:4321",
];

export function isAllowedCoachLeadOrigin(origin: string | null | undefined): origin is string {
  return typeof origin === "string" && COACH_LEAD_ALLOWED_ORIGINS.includes(origin);
}

// ─────────────────────────────────────────────────────────────────────────────
// Rate limit
// ─────────────────────────────────────────────────────────────────────────────

export const COACH_LEAD_RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 } as const;

/**
 * Ventana deslizante por clave (la IP), EN MEMORIA de la instancia. En Vercel cada
 * instancia de la función tiene su propio mapa y se pierde en cada cold start, así que
 * el tope real es «5 cada 10 min por IP y por instancia»: frena a alguien apretando
 * enviar en loop o a un script ingenuo, no a un ataque distribuido. Si eso pasa, el
 * siguiente escalón es Vercel Firewall / KV, no este mapa.
 */
export function createSlidingWindowLimiter(opts: { max: number; windowMs: number; maxKeys?: number }) {
  const hits = new Map<string, number[]>();
  const maxKeys = opts.maxKeys ?? 10_000;
  return {
    /** Registra un intento y dice si entra en la ventana. */
    hit(key: string, now: number = Date.now()): boolean {
      const since = now - opts.windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > since);
      if (recent.length >= opts.max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.delete(key); // reinserta al final: el Map queda en orden de uso
      hits.set(key, recent);
      if (hits.size > maxKeys) {
        const oldest = hits.keys().next().value;
        if (oldest !== undefined) hits.delete(oldest);
      }
      return true;
    },
    reset() {
      hits.clear();
    },
  };
}

/** La IP del cliente detrás del proxy de Vercel. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

// ─────────────────────────────────────────────────────────────────────────────
// Body
// ─────────────────────────────────────────────────────────────────────────────

export const COACH_LEAD_MAX_BODY_BYTES = 16 * 1024;

const rawText = (max: number) => z.string().max(max).nullish();

/** Lo que manda el formulario. Los normalizadores de verdad son los del CRM. */
export const coachLeadFormSchema = z.object({
  name: z.string().max(200),
  instagram: rawText(200),
  whatsapp: rawText(60),
  email: rawText(254),
  clientsEstimate: z.union([z.number(), z.string().max(12)]).nullish(),
  city: rawText(120),
  message: rawText(4000),
  locale: z.enum(["es", "en"]).default("es"),
  /** Honeypot: un campo oculto que una persona nunca completa. */
  website: z.string().max(500).nullish(),
});
export type CoachLeadForm = z.infer<typeof coachLeadFormSchema>;

export function isHoneypotFilled(form: Pick<CoachLeadForm, "website">): boolean {
  return typeof form.website === "string" && form.website.trim().length > 0;
}

export const COACH_LEAD_MESSAGE_MAX = 2000;
export const COACH_LEAD_TIMEZONE = "America/Argentina/Buenos_Aires";
export const DAY_MS = 24 * 60 * 60 * 1000;

export type CoachLeadInputResult =
  | { ok: true; input: CoachCrmLeadInput; message: string | null }
  | { ok: false; error: string };

/**
 * Body ya validado → el `CoachCrmLeadInput` del CRM: `source: formulario`, el dueño
 * por defecto, seguimiento mañana (día civil de Buenos Aires, guardado al mediodía UTC
 * como cualquier seguimiento). Exige al menos un canal de contacto válido.
 */
export function toCoachCrmLeadInput(
  form: CoachLeadForm,
  opts: { owner: string | null; now: Date },
): CoachLeadInputResult {
  const parsed = coachCrmLeadInputSchema.safeParse({
    name: form.name,
    instagram: form.instagram ?? null,
    whatsapp: form.whatsapp ?? null,
    email: form.email ?? null,
    city: form.city ?? null,
    clientsEstimate: form.clientsEstimate ?? null,
    source: "formulario",
    owner: opts.owner,
    notes: "",
    nextFollowUpOn: civilDateToday(COACH_LEAD_TIMEZONE, new Date(opts.now.getTime() + DAY_MS)),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }
  const input = parsed.data;
  if (!input.instagram && !input.whatsapp && !input.email) {
    return { ok: false, error: "Dejanos al menos un contacto: Instagram, WhatsApp o email." };
  }
  const message = (form.message ?? "").trim().slice(0, COACH_LEAD_MESSAGE_MAX);
  return { ok: true, input, message: message.length > 0 ? message : null };
}

/** La nota de la actividad que deja el formulario en la línea de tiempo del lead. */
export function coachLeadActivityNote(message: string | null, opts: { duplicate: boolean; locale: "es" | "en" }): string {
  const head = opts.duplicate ? "Volvió a escribir por el formulario del sitio" : "Llegó por el formulario del sitio";
  const lang = opts.locale === "en" ? " (en inglés)" : "";
  return message ? `${head}${lang}:\n\n${message}` : `${head}${lang}.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Mail interno
// ─────────────────────────────────────────────────────────────────────────────

/** `a@x.com, b@y.com` → lista. */
export function parseRecipientList(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * A quién avisa el formulario: `GC_FITNESS_CRM_INBOX_TO`; sin ella, los del digest
 * de salud (`GC_FITNESS_HEALTH_DIGEST_TO`), que son el dueño. El primero es además el
 * `owner` del lead nuevo.
 */
export function coachLeadInboxRecipients(env: Record<string, string | undefined>): string[] {
  const inbox = parseRecipientList(env.GC_FITNESS_CRM_INBOX_TO);
  return inbox.length > 0 ? inbox : parseRecipientList(env.GC_FITNESS_HEALTH_DIGEST_TO);
}

export interface CoachLeadMail {
  subject: string;
  text: string;
  html: string;
}

export function buildCoachLeadMail(args: {
  input: CoachCrmLeadInput;
  message: string | null;
  locale: "es" | "en";
  leadUrl: string;
  duplicate: boolean;
}): CoachLeadMail {
  const { input, message, locale, leadUrl, duplicate } = args;
  const subject = duplicate
    ? `CRM: ${input.name} volvió a escribir por el formulario`
    : `CRM: nuevo lead de coach — ${input.name}`;
  const rows: Array<[string, string | null]> = [
    ["Nombre", input.name],
    ["Instagram", input.instagram ? `@${input.instagram}` : null],
    ["WhatsApp", input.whatsapp],
    ["Email", input.email],
    ["Clientes", input.clientsEstimate === null ? null : String(input.clientsEstimate)],
    ["Ciudad", input.city],
    ["Idioma", locale],
  ];
  const filled = rows.filter((r): r is [string, string] => r[1] !== null);
  const intro = duplicate
    ? "Alguien que ya estaba en el CRM volvió a escribir desde el formulario del sitio. Le sumamos una actividad al lead existente."
    : "Llegó un lead nuevo desde el formulario del sitio. Quedó en «nuevo» con seguimiento para mañana.";
  const text = [
    intro,
    "",
    ...filled.map(([k, v]) => `${k}: ${v}`),
    ...(message ? ["", "Mensaje:", message] : []),
    "",
    `Abrir en el CRM: ${leadUrl}`,
  ].join("\n");
  const e = escapeHtml;
  const html = [
    `<p>${e(intro)}</p>`,
    `<table cellpadding="4" style="border-collapse:collapse">`,
    ...filled.map(([k, v]) => `<tr><td style="color:#666">${e(k)}</td><td><strong>${e(v)}</strong></td></tr>`),
    `</table>`,
    ...(message ? [`<p style="color:#666;margin-bottom:4px">Mensaje:</p>`, `<blockquote style="white-space:pre-wrap;margin:0 0 0 8px">${e(message)}</blockquote>`] : []),
    `<p><a href="${e(leadUrl)}">Abrir en el CRM</a></p>`,
  ].join("\n");
  return { subject, text, html };
}
