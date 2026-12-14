// coach-plans-model.ts — el cupo de clientes de cada coach (golden-crow-website#650,
// épica #580). Puro: tipos, zod, el cupo efectivo y el conteo contra el cupo.
//
// ## `coach_plans/{coachId}`
//
// | campo        | tipo              | notas |
// |--------------|-------------------|-------|
// | `maxClients` | number            | entero ≥ 0; cuántos clientes puede tener el coach |
// | `updatedAt`  | Timestamp         | lo sella el admin al guardar |
// | `updatedBy`  | string            | uid del admin |
// | `note`       | string (opcional) | por qué (p. ej. «pagó diciembre») |
//
// Lo escribe SÓLO un admin (claim `admin`) desde `/gc-fitness/admin/billing?tab=coaches`
// (`coach-plans-actions.ts`); lo lee el propio coach o un admin (reglas en gc-fitness).
// **Sin doc = 3**: los 3 clientes gratis de precios v2 (#649) son también el cupo
// inicial. Los coaches que ya existían se backfillean a 100 desde gc-fitness.
//
// ## Qué cuenta contra el cupo
//
// Clientes vinculados (`users` con `coachId == coach`, `role == "client"`, sin
// `deleted`/`disabled`) + invitaciones pendientes (los `user_mirror` que pre-creó el
// coach y que todavía no se convirtieron en cuenta: un mirror cuyo email canónico ya
// está entre los vinculados no suma dos veces). Igual que el roster de `/clients`.

import { z } from "zod";

import { BLOG_SITE_ORIGIN } from "./blog-links";
import { FREE_CLIENTS_PER_COACH } from "./coach-pricing";
import { normalizeMirrorEmail } from "./email-normalization";

/** Cupo de un coach sin `coach_plans/{coachId}`: los clientes gratis de la tarifa. */
export const DEFAULT_COACH_MAX_CLIENTS = FREE_CLIENTS_PER_COACH;
/** Tope del editor: un número absurdo es un error de tipeo, no un plan. */
export const COACH_MAX_CLIENTS_LIMIT = 10_000;
export const COACH_PLAN_NOTE_MAX = 500;

export interface CoachPlan {
  coachId: string;
  maxClients: number;
  updatedAtISO: string | null;
  updatedBy: string | null;
  note: string | null;
}

function isValidMax(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= COACH_MAX_CLIENTS_LIMIT;
}

function toIsoMaybe(value: unknown): string | null {
  if (value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return null;
}

/** Doc → plan. Un `maxClients` inválido (o ausente) se trata como si no hubiera plan. */
export function decodeCoachPlan(coachId: string, data: Record<string, unknown> | null | undefined): CoachPlan | null {
  if (!data || !isValidMax(data.maxClients)) return null;
  return {
    coachId,
    maxClients: data.maxClients,
    updatedAtISO: toIsoMaybe(data.updatedAt),
    updatedBy: typeof data.updatedBy === "string" && data.updatedBy ? data.updatedBy : null,
    note: typeof data.note === "string" && data.note.trim() ? data.note.trim() : null,
  };
}

/** El cupo que rige: el del plan, o 3 si no hay plan (o el doc está roto). */
export function effectiveMaxClients(plan: Pick<CoachPlan, "maxClients"> | { maxClients?: unknown } | null | undefined): number {
  const max = plan?.maxClients;
  return isValidMax(max) ? max : DEFAULT_COACH_MAX_CLIENTS;
}

export interface CoachClientUsage {
  linked: number;
  pending: number;
  /** linked + pending: lo que ocupa el cupo. */
  used: number;
  max: number;
  /** Lugares libres (nunca negativo: un coach puede quedar por encima si le bajan el cupo). */
  remaining: number;
  /** used ≥ max: no puede sumar a nadie más. */
  atCap: boolean;
}

export function coachClientUsage({ linked, pending, max }: { linked: number; pending: number; max: number }): CoachClientUsage {
  const l = Math.max(0, Math.floor(linked) || 0);
  const p = Math.max(0, Math.floor(pending) || 0);
  const m = Math.max(0, Math.floor(max) || 0);
  const used = l + p;
  return { linked: l, pending: p, used, max: m, remaining: Math.max(m - used, 0), atCap: used >= m };
}

// ── conteo ───────────────────────────────────────────────────────────────────────

/** Lo mínimo de un `users/{uid}` para contarlo. */
export interface CoachCountUserDoc {
  id: string;
  coachId?: unknown;
  role?: unknown;
  email?: unknown;
  deleted?: unknown;
  disabled?: unknown;
}

/** Lo mínimo de un `user_mirror/{email}`. */
export interface CoachCountMirrorDoc {
  id: string;
  coachId?: unknown;
  email?: unknown;
}

/** ¿Este `users` doc ocupa un lugar del cupo de `coachId`? */
export function isLinkedClientOf(doc: CoachCountUserDoc, coachId: string): boolean {
  return (
    doc.coachId === coachId &&
    doc.id !== coachId && // el admin «coach de sí mismo» (coach-less) no es su propio cliente
    doc.role === "client" &&
    doc.deleted !== true &&
    doc.disabled !== true
  );
}

/**
 * Cuenta vinculados y pendientes POR coach. Los `users` y `user_mirror` pueden traer
 * docs de otros coaches (la vista del admin pasa todo junto): se agrupan por `coachId`.
 */
export function countClientsByCoach(
  users: CoachCountUserDoc[],
  mirrors: CoachCountMirrorDoc[],
): Map<string, { linked: number; pending: number }> {
  const out = new Map<string, { linked: number; pending: number }>();
  const linkedEmails = new Map<string, Set<string>>();
  const bucket = (coachId: string) => {
    let b = out.get(coachId);
    if (!b) {
      b = { linked: 0, pending: 0 };
      out.set(coachId, b);
    }
    return b;
  };
  for (const u of users) {
    if (typeof u.coachId !== "string" || !u.coachId) continue;
    if (!isLinkedClientOf(u, u.coachId)) continue;
    bucket(u.coachId).linked += 1;
    if (typeof u.email === "string" && u.email.trim()) {
      let set = linkedEmails.get(u.coachId);
      if (!set) {
        set = new Set();
        linkedEmails.set(u.coachId, set);
      }
      set.add(normalizeMirrorEmail(u.email));
    }
  }
  for (const m of mirrors) {
    if (typeof m.coachId !== "string" || !m.coachId) continue;
    const raw = typeof m.email === "string" && m.email.trim() ? m.email : m.id;
    const email = normalizeMirrorEmail(raw);
    if (!email) continue;
    // El mirror de alguien que ya tiene cuenta con este coach es el mismo lugar.
    if (linkedEmails.get(m.coachId)?.has(email)) continue;
    bucket(m.coachId).pending += 1;
  }
  return out;
}

/** Atajo para un solo coach. */
export function countClientsForCoach(
  coachId: string,
  users: CoachCountUserDoc[],
  mirrors: CoachCountMirrorDoc[],
): { linked: number; pending: number } {
  return (
    countClientsByCoach(
      users.filter((u) => u.coachId === coachId),
      mirrors.filter((m) => m.coachId === coachId),
    ).get(coachId) ?? { linked: 0, pending: 0 }
  );
}

// ── entrada del admin ────────────────────────────────────────────────────────────

/** Un id de doc de Firestore sano: sin barras y no reservado (`/^__.*__$/` hace throw en `.doc()`). */
export function isCoachPlanId(id: unknown): id is string {
  return typeof id === "string" && id.length > 0 && id.length <= 128 && !id.includes("/") && !/^__.*__$/.test(id);
}

export const setCoachMaxClientsSchema = z.object({
  coachId: z.string().refine(isCoachPlanId, "Coach inválido."),
  maxClients: z
    .number({ message: "El cupo tiene que ser un número." })
    .int("El cupo tiene que ser un número entero.")
    .min(0, "El cupo no puede ser negativo.")
    .max(COACH_MAX_CLIENTS_LIMIT, `El cupo no puede pasar de ${COACH_MAX_CLIENTS_LIMIT}.`),
  /** undefined = no tocar la nota; "" = borrarla. */
  note: z
    .string()
    .max(COACH_PLAN_NOTE_MAX, `La nota no puede pasar de ${COACH_PLAN_NOTE_MAX} caracteres.`)
    .optional(),
});

export type SetCoachMaxClientsInput = z.infer<typeof setCoachMaxClientsSchema>;

// ── la vista del admin ───────────────────────────────────────────────────────────

export interface CoachPlanRow {
  coachId: string;
  coachName: string;
  coachEmail: string;
  linked: number;
  pending: number;
  used: number;
  max: number;
  /** true si hay `coach_plans/{coachId}`; false = rige el default de 3. */
  hasPlan: boolean;
  atCap: boolean;
  note: string | null;
  updatedAtISO: string | null;
}

/** Primero los que están en el tope (son los que van a escribir), después por nombre. */
export function sortCoachPlanRows<T extends CoachPlanRow>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      Number(b.atCap) - Number(a.atCap) ||
      b.used - a.used ||
      (a.coachName || a.coachEmail || a.coachId).localeCompare(b.coachName || b.coachEmail || b.coachId),
  );
}

// ── el aviso del portal ──────────────────────────────────────────────────────────

/** El formulario «Quiero Corvo» de la página de precios, en la lengua del coach. */
export function coachCapContactUrl(locale: string | null | undefined): string {
  return /^en(-|_|$)/i.test((locale ?? "").trim())
    ? `${BLOG_SITE_ORIGIN}/en/gc-fitness/pricing/#get-corvo`
    : `${BLOG_SITE_ORIGIN}/gc-fitness/precios/#quiero-corvo`;
}
