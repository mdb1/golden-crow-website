// coach-crm-model.ts — el CRM de coaches del admin de Corvo (golden-crow-website#584,
// épica #580). Puro: tipos, zod, enums, transiciones, normalizadores y la selección
// en memoria que usa la lista. Nada de Firestore acá — eso vive en
// `coach-crm-actions.ts`.
//
// ## `coach_crm_leads/{id}` (reglas: sólo admin; lo escribe sólo el backoffice)
//
// | campo                 | tipo                       | notas |
// |-----------------------|----------------------------|-------|
// | `name`                | string                     | obligatorio; la persona |
// | `brand`               | string \| null             | gimnasio / marca |
// | `city`, `country`     | string \| null             | texto libre; la ciudad filtra la lista |
// | `instagram`           | string \| null             | handle NORMALIZADO (sin @, minúsculas) — clave de dedupe |
// | `whatsapp`            | string \| null             | E.164-ish (`+549…`) — clave de dedupe; alimenta `wa.me` |
// | `email`               | string \| null             | minúsculas — clave de dedupe; es el que va a `coach_allowlist` al convertir |
// | `website`             | string \| null             | URL con esquema |
// | `clientsEstimate`     | number \| null             | entero ≥ 0; cuántos alumnos dice tener |
// | `estimatedMonthlyUsd` | number \| null             | DERIVADO en cada escritura: `coachMonthlyPriceUsd(clientsEstimate)` |
// | `source`              | `instagram\|referido\|formulario\|evento\|otro` | de dónde salió |
// | `status`              | ver `COACH_CRM_STATUSES`   | `activo` SÓLO por `convertToCoach` |
// | `owner`               | string                     | email del admin que lo sigue (default: quien lo creó) |
// | `nextFollowUpAt`      | Timestamp \| null          | mediodía UTC del día civil elegido (ver `civilDateToFollowUpInstant`) |
// | `lastContactAt`       | Timestamp \| null          | lo sella `logContact` |
// | `notes`               | string                     | nota fija del lead (la línea de tiempo va en `activities`) |
// | `coachUid`            | string \| null             | uid del usuario cuando se convierte y ya existe |
// | `createdAt/By`, `updatedAt/By` | Timestamp / uid   | |
//
// ## `coach_crm_leads/{id}/activities/{id}`
//
// `{ type: note|status|contact|import|converted|created|updated, channel?: whatsapp|email|instagram|llamada,
//    fromStatus?, toStatus?, note?, createdAt, createdBy, createdByEmail }`.

import { z } from "zod";

import { coachMonthlyPriceUsd } from "./coach-pricing";

// ─────────────────────────────────────────────────────────────────────────────
// Enums
// ─────────────────────────────────────────────────────────────────────────────

export const COACH_CRM_STATUSES = [
  "nuevo",
  "contactado",
  "respondio",
  "demo",
  "prueba",
  "activo",
  "sin_respuesta",
  "no_interesado",
  "no_encaja",
] as const;
export type CoachCrmStatus = (typeof COACH_CRM_STATUSES)[number];

/** Los del embudo, en orden; los otros tres son salidas. */
export const COACH_CRM_FUNNEL_STATUSES: readonly CoachCrmStatus[] = [
  "nuevo",
  "contactado",
  "respondio",
  "demo",
  "prueba",
  "activo",
];
export const COACH_CRM_EXIT_STATUSES: readonly CoachCrmStatus[] = [
  "sin_respuesta",
  "no_interesado",
  "no_encaja",
];

export const COACH_CRM_SOURCES = ["instagram", "referido", "formulario", "evento", "otro"] as const;
export type CoachCrmSource = (typeof COACH_CRM_SOURCES)[number];

export const COACH_CRM_CHANNELS = ["whatsapp", "email", "instagram", "llamada"] as const;
export type CoachCrmChannel = (typeof COACH_CRM_CHANNELS)[number];

export const COACH_CRM_ACTIVITY_TYPES = [
  "created",
  "updated",
  "note",
  "status",
  "contact",
  "import",
  "converted",
] as const;
export type CoachCrmActivityType = (typeof COACH_CRM_ACTIVITY_TYPES)[number];

export function isCoachCrmStatus(value: unknown): value is CoachCrmStatus {
  return typeof value === "string" && (COACH_CRM_STATUSES as readonly string[]).includes(value);
}
export function isCoachCrmSource(value: unknown): value is CoachCrmSource {
  return typeof value === "string" && (COACH_CRM_SOURCES as readonly string[]).includes(value);
}
export function isCoachCrmChannel(value: unknown): value is CoachCrmChannel {
  return typeof value === "string" && (COACH_CRM_CHANNELS as readonly string[]).includes(value);
}

/**
 * Cualquier estado puede pasar a cualquier otro con un click, SALVO `activo`:
 * a ése se llega sólo por «Convertir en coach» (que agrega el email a
 * `coach_allowlist`). Volver desde `activo` sí se permite (un coach que se da de
 * baja vuelve a `no_interesado`, por ejemplo).
 */
export function canTransitionStatus(from: CoachCrmStatus, to: CoachCrmStatus): boolean {
  if (from === to) return false;
  return to !== "activo";
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalizadores
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `@Handle`, `instagram.com/handle/`, `https://www.instagram.com/handle?igsh=…`
 * → `handle` (minúsculas). `null` si queda vacío o no parece un handle.
 */
export function normalizeInstagram(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;
  const url = s.match(/instagram\.com\/([^/?#\s]+)/i);
  if (url) s = url[1];
  s = s.replace(/^@+/, "").replace(/\/+$/, "").toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(s)) return null;
  return s;
}

/**
 * E.164-ish. Acepta `+54 9 11 5555-5555`, `0054…`, `wa.me/549…`, `11 5555 5555`
 * (sin código → `defaultCountryCode`, Argentina). Devuelve `+<dígitos>` con 8–15 dígitos, o
 * `null` si no da para un teléfono. Quita el 0 de trunk nacional.
 */
export function normalizeWhatsapp(
  raw: string | null | undefined,
  defaultCountryCode = "54",
): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/^['"‘’]+/, ""); // el `'` que la exportación antepone (guardia anti-fórmula)
  if (!s) return null;
  const link = /^(https?:\/\/)?(wa\.me|api\.whatsapp\.com\/send\?phone=)\/?/i;
  const fromLink = link.test(s);
  s = s.replace(/^whatsapp:/i, "").replace(link, "");
  const international = fromLink || s.startsWith("+") || s.startsWith("00");
  let digits = s.replace(/\D/g, "");
  if (s.startsWith("00")) digits = digits.replace(/^00/, "");
  if (!international) {
    digits = digits.replace(/^0+/, "");
    digits = `${defaultCountryCode}${digits}`;
  }
  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  return z.string().email().safeParse(s).success ? s : null;
}

export function normalizeWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s)) return null; // otro esquema (ftp://…)
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** Texto libre: recorta, colapsa espacios, vacío → null. */
export function normalizeText(raw: string | null | undefined, max = 200): string | null {
  if (raw === null || raw === undefined) return null;
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return null;
  return s.slice(0, max);
}

// ─────────────────────────────────────────────────────────────────────────────
// Zod
// ─────────────────────────────────────────────────────────────────────────────

const optionalText = (max: number) =>
  z
    .string().nullish()
    .transform((v) => normalizeText(v ?? null, max));

const clientsEstimateSchema = z
  .union([z.number(), z.string()]).nullish()
  .transform((v, ctx) => {
    if (v === null || v === undefined) return null;
    const s = typeof v === "number" ? String(v) : v.trim();
    if (s === "") return null;
    const n = Number(s);
    if (!Number.isInteger(n) || n < 0 || n > 100000) {
      ctx.addIssue({ code: "custom", message: "Clientes estimados: un entero de 0 en adelante." });
      return z.NEVER;
    }
    return n;
  });

const civilDateSchema = z
  .string().nullish()
  .transform((v, ctx) => {
    if (v === null || v === undefined) return null;
    const s = v.trim();
    if (s === "") return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T12:00:00Z`))) {
      ctx.addIssue({ code: "custom", message: "Fecha inválida (AAAA-MM-DD)." });
      return z.NEVER;
    }
    return s;
  });

/** Los campos que el admin edita a mano (alta y edición comparten la forma). */
export const coachCrmLeadInputSchema = z.object({
  name: z
    .string()
    .transform((v) => normalizeText(v, 120))
    .refine((v): v is string => v !== null, { message: "El nombre es obligatorio." }),
  brand: optionalText(120),
  city: optionalText(80),
  country: optionalText(80),
  instagram: z
    .string().nullish()
    .transform((v, ctx) => {
      if (!v || !v.trim()) return null;
      const h = normalizeInstagram(v);
      if (!h) ctx.addIssue({ code: "custom", message: "Instagram inválido (usá el handle o el link del perfil)." });
      return h;
    }),
  whatsapp: z
    .string().nullish()
    .transform((v, ctx) => {
      if (!v || !v.trim()) return null;
      const p = normalizeWhatsapp(v);
      if (!p) ctx.addIssue({ code: "custom", message: "WhatsApp inválido (código de país + número)." });
      return p;
    }),
  email: z
    .string().nullish()
    .transform((v, ctx) => {
      if (!v || !v.trim()) return null;
      const e = normalizeEmail(v);
      if (!e) ctx.addIssue({ code: "custom", message: "Email inválido." });
      return e;
    }),
  website: z
    .string().nullish()
    .transform((v, ctx) => {
      if (!v || !v.trim()) return null;
      const w = normalizeWebsite(v);
      if (!w) ctx.addIssue({ code: "custom", message: "Sitio web inválido." });
      return w;
    }),
  clientsEstimate: clientsEstimateSchema,
  source: z.enum(COACH_CRM_SOURCES).default("otro"),
  owner: z
    .string().nullish()
    .transform((v) => normalizeEmail(v ?? null)),
  notes: z
    .string().nullish()
    .transform((v) => (v ?? "").trim().slice(0, 4000)),
  nextFollowUpOn: civilDateSchema,
});
export type CoachCrmLeadInput = z.infer<typeof coachCrmLeadInputSchema>;

export const coachCrmSetStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(COACH_CRM_STATUSES),
  note: z.string().trim().max(2000).optional(),
});

export const coachCrmNoteSchema = z.object({
  id: z.string().min(1),
  note: z.string().trim().min(1, "La nota no puede estar vacía.").max(4000),
});

export const coachCrmLogContactSchema = z.object({
  id: z.string().min(1),
  channel: z.enum(COACH_CRM_CHANNELS),
  note: z.string().trim().max(2000).optional(),
  /** Sin esto el contacto sólo sella `lastContactAt`; con esto además pasa a `contactado` si estaba en `nuevo`. */
  advanceFromNuevo: z.boolean().default(true),
});

export const coachCrmSetFollowUpSchema = z.object({
  id: z.string().min(1),
  nextFollowUpOn: civilDateSchema,
});

// ─────────────────────────────────────────────────────────────────────────────
// Tipos de lectura (lo que viaja a la UI; fechas en ISO)
// ─────────────────────────────────────────────────────────────────────────────

export interface CoachCrmLead {
  id: string;
  name: string;
  brand: string | null;
  city: string | null;
  country: string | null;
  instagram: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  clientsEstimate: number | null;
  estimatedMonthlyUsd: number | null;
  source: CoachCrmSource;
  status: CoachCrmStatus;
  owner: string;
  nextFollowUpAtISO: string | null;
  lastContactAtISO: string | null;
  notes: string;
  coachUid: string | null;
  createdAtISO: string | null;
  updatedAtISO: string | null;
}

export interface CoachCrmActivity {
  id: string;
  type: CoachCrmActivityType;
  channel: CoachCrmChannel | null;
  fromStatus: CoachCrmStatus | null;
  toStatus: CoachCrmStatus | null;
  note: string | null;
  createdAtISO: string | null;
  createdBy: string | null;
  createdByEmail: string | null;
}

export function toIsoMaybe(value: unknown): string | null {
  if (value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Un doc de Firestore (ya `.data()`) → `CoachCrmLead`. Tolerante: campos raros caen a null/default. */
export function decodeCoachCrmLead(id: string, raw: Record<string, unknown>): CoachCrmLead {
  const clientsEstimate = num(raw.clientsEstimate);
  return {
    id,
    name: str(raw.name) ?? "",
    brand: str(raw.brand),
    city: str(raw.city),
    country: str(raw.country),
    instagram: str(raw.instagram),
    whatsapp: str(raw.whatsapp),
    email: str(raw.email),
    website: str(raw.website),
    clientsEstimate,
    estimatedMonthlyUsd: num(raw.estimatedMonthlyUsd) ?? estimatedMonthlyUsd(clientsEstimate),
    source: isCoachCrmSource(raw.source) ? raw.source : "otro",
    status: isCoachCrmStatus(raw.status) ? raw.status : "nuevo",
    owner: str(raw.owner) ?? "",
    nextFollowUpAtISO: toIsoMaybe(raw.nextFollowUpAt),
    lastContactAtISO: toIsoMaybe(raw.lastContactAt),
    notes: typeof raw.notes === "string" ? raw.notes : "",
    coachUid: str(raw.coachUid),
    createdAtISO: toIsoMaybe(raw.createdAt),
    updatedAtISO: toIsoMaybe(raw.updatedAt),
  };
}

export function decodeCoachCrmActivity(id: string, raw: Record<string, unknown>): CoachCrmActivity {
  const type = (COACH_CRM_ACTIVITY_TYPES as readonly string[]).includes(String(raw.type))
    ? (raw.type as CoachCrmActivityType)
    : "note";
  return {
    id,
    type,
    channel: isCoachCrmChannel(raw.channel) ? raw.channel : null,
    fromStatus: isCoachCrmStatus(raw.fromStatus) ? raw.fromStatus : null,
    toStatus: isCoachCrmStatus(raw.toStatus) ? raw.toStatus : null,
    note: str(raw.note),
    createdAtISO: toIsoMaybe(raw.createdAt),
    createdBy: str(raw.createdBy),
    createdByEmail: str(raw.createdByEmail),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Derivados
// ─────────────────────────────────────────────────────────────────────────────

/** `coachMonthlyPriceUsd` sobre la estimación; null sin estimación. */
export function estimatedMonthlyUsd(clientsEstimate: number | null): number | null {
  if (clientsEstimate === null) return null;
  return coachMonthlyPriceUsd(clientsEstimate);
}

/**
 * Las claves por las que dos leads son «el mismo coach»: handle de Instagram,
 * email y WhatsApp ya normalizados. Un lead sin ninguna no deduplica.
 */
export interface CoachCrmDedupeKeys {
  instagram: string | null;
  email: string | null;
  whatsapp: string | null;
}
export function dedupeKeys(lead: Pick<CoachCrmDedupeKeys, "instagram" | "email" | "whatsapp">): string[] {
  const keys: string[] = [];
  if (lead.instagram) keys.push(`ig:${lead.instagram}`);
  if (lead.email) keys.push(`em:${lead.email}`);
  if (lead.whatsapp) keys.push(`wa:${lead.whatsapp}`);
  return keys;
}

/**
 * El día civil elegido en el `<input type="date">` → instante guardado: mediodía
 * UTC. Así el día civil leído en cualquier zona entre UTC-11 y UTC+11 es el
 * mismo que se eligió, sin guardar la zona del admin.
 */
export function civilDateToFollowUpInstant(civil: string): Date {
  return new Date(`${civil}T12:00:00.000Z`);
}

/** Instante ISO → día civil `AAAA-MM-DD` en una zona IANA. */
export function civilDateInZone(iso: string, timeZone: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Vence hoy = tiene seguimiento y su día civil (en la zona del admin) es hoy O YA PASÓ. */
export function isFollowUpDue(lead: Pick<CoachCrmLead, "nextFollowUpAtISO">, todayCivil: string, timeZone: string): boolean {
  if (!lead.nextFollowUpAtISO) return false;
  return civilDateInZone(lead.nextFollowUpAtISO, timeZone) <= todayCivil;
}

// ─────────────────────────────────────────────────────────────────────────────
// Selección en memoria (la lista trae hasta `COACH_CRM_LIST_WINDOW` docs y filtra acá:
// `status in` + `orderBy` pediría un índice compuesto por combinación de filtros, y
// el CRM son cientos de leads, no millones)
// ─────────────────────────────────────────────────────────────────────────────

export const COACH_CRM_LIST_WINDOW = 500;
export const COACH_CRM_PAGE_SIZE = 200;

export interface CoachCrmListFilters {
  status: CoachCrmStatus[];
  owner: string | null;
  source: CoachCrmSource | null;
  city: string | null;
  dueToday: boolean;
  q: string;
}

export const EMPTY_COACH_CRM_FILTERS: CoachCrmListFilters = {
  status: [],
  owner: null,
  source: null,
  city: null,
  dueToday: false,
  q: "",
};

const foldText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function leadMatchesQuery(lead: CoachCrmLead, q: string): boolean {
  const needle = foldText(q.trim());
  if (!needle) return true;
  const hay = foldText(
    [lead.name, lead.brand, lead.city, lead.country, lead.instagram, lead.email, lead.whatsapp, lead.owner, lead.notes]
      .filter((v): v is string => typeof v === "string" && v.length > 0)
      .join(" \n "),
  );
  return needle.split(/\s+/).every((word) => hay.includes(word));
}

/**
 * Orden de la lista: primero los que tienen próximo seguimiento (el más
 * próximo arriba), después el resto por `updatedAt` descendente.
 */
export function compareLeads(a: CoachCrmLead, b: CoachCrmLead): number {
  if (a.nextFollowUpAtISO && b.nextFollowUpAtISO) {
    const cmp = a.nextFollowUpAtISO.localeCompare(b.nextFollowUpAtISO);
    if (cmp !== 0) return cmp;
  } else if (a.nextFollowUpAtISO) {
    return -1;
  } else if (b.nextFollowUpAtISO) {
    return 1;
  }
  return (b.updatedAtISO ?? "").localeCompare(a.updatedAtISO ?? "");
}

export function selectCoachCrmLeads(
  leads: CoachCrmLead[],
  filters: CoachCrmListFilters,
  todayCivil: string,
  timeZone: string,
): CoachCrmLead[] {
  return leads
    .filter((lead) => {
      if (filters.status.length > 0 && !filters.status.includes(lead.status)) return false;
      if (filters.owner && lead.owner !== filters.owner) return false;
      if (filters.source && lead.source !== filters.source) return false;
      if (filters.city && foldText(lead.city ?? "") !== foldText(filters.city)) return false;
      if (filters.dueToday && !isFollowUpDue(lead, todayCivil, timeZone)) return false;
      if (!leadMatchesQuery(lead, filters.q)) return false;
      return true;
    })
    .sort(compareLeads);
}

export type CoachCrmStatusCounts = Record<CoachCrmStatus, number>;

export function countByStatus(leads: Pick<CoachCrmLead, "status">[]): CoachCrmStatusCounts {
  const counts = Object.fromEntries(COACH_CRM_STATUSES.map((s) => [s, 0])) as CoachCrmStatusCounts;
  for (const lead of leads) counts[lead.status] += 1;
  return counts;
}

/** Los seguimientos vencidos/de hoy, los más atrasados primero. */
export function dueFollowUps(leads: CoachCrmLead[], todayCivil: string, timeZone: string): CoachCrmLead[] {
  return leads
    .filter((l) => isFollowUpDue(l, todayCivil, timeZone) && l.status !== "activo")
    .sort((a, b) => (a.nextFollowUpAtISO ?? "").localeCompare(b.nextFollowUpAtISO ?? ""));
}

/** `?status=nuevo,contactado&owner=…&source=…&city=…&due=1&q=…` → filtros. */
export function parseCoachCrmFilters(sp: Record<string, string | string[] | undefined>): CoachCrmListFilters {
  const one = (k: string): string | null => {
    const v = sp[k];
    const s = Array.isArray(v) ? v[0] : v;
    return typeof s === "string" && s.trim().length > 0 ? s.trim() : null;
  };
  const statusRaw = sp.status;
  const statusList = (Array.isArray(statusRaw) ? statusRaw : statusRaw ? [statusRaw] : [])
    .flatMap((s) => s.split(","))
    .map((s) => s.trim())
    .filter(isCoachCrmStatus);
  const source = one("source");
  return {
    status: Array.from(new Set(statusList)),
    owner: normalizeEmail(one("owner")),
    source: isCoachCrmSource(source) ? source : null,
    city: one("city"),
    dueToday: one("due") === "1",
    q: one("q") ?? "",
  };
}

/** Filtros → query string (sin `?`), omitiendo los vacíos. */
export function coachCrmFiltersToQuery(filters: Partial<CoachCrmListFilters>): string {
  const params = new URLSearchParams();
  if (filters.status && filters.status.length > 0) params.set("status", filters.status.join(","));
  if (filters.owner) params.set("owner", filters.owner);
  if (filters.source) params.set("source", filters.source);
  if (filters.city) params.set("city", filters.city);
  if (filters.dueToday) params.set("due", "1");
  if (filters.q && filters.q.trim()) params.set("q", filters.q.trim());
  return params.toString();
}

export function instagramUrl(handle: string): string {
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`;
}
