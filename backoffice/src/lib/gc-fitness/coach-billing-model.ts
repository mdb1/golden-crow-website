// coach-billing-model.ts — la facturación mensual de coaches en el admin de Corvo
// (golden-crow-website#586, épica #580). Puro: tipos, zod, meses, totales y CSV.
//
// Lee `coach_billing_months/{coachId}_{YYYY-MM}`, que escribe la function de
// gc-fitness `computeCoachBilling` (#1812, `functions/src/billing/computeCoachBilling.ts`;
// schema en `.planning/schemas/coach_billing_months.md` de ese repo). Reparto de
// escritura — no lo rompas:
//
//   - los NÚMEROS (`coachId, month, activeClients, activeClientIds, amountUsd,
//     freeClients, paidClients, paidUsd, totalUsd, computedAt`) los escribe SÓLO
//     la function (precios v2, gc-fitness #1832; un recálculo borra los viejos
//     `tier1Clients`/`tier2Clients`)
//     (el cron `computeCoachBillingMonthly` el 1.º a las 06:00 de Buenos Aires, o
//     el callable `computeCoachBilling` que dispara «Recalcular mes»);
//   - `status` / `paidAt` / `note` (+ `updatedBy` / `updatedAt`) los escribe SÓLO
//     el admin desde `/gc-fitness/admin/billing`; un recálculo nunca los toca.
//
// El mes es el civil de Buenos Aires (UTC-3, sin horario de verano), igual que la
// function: «el mes cerrado» el 1.º a la madrugada de Argentina sigue siendo el
// anterior aunque en UTC ya sea el día 1.

import { z } from "zod";

import { coachMonthlyPriceUsd } from "./coach-pricing";
import { csvCell } from "./payments-model";

export const COACH_BILLING_FUNCTION = "computeCoachBilling";
/** Región del callable (`onCall({ region: "us-central1" })` en gc-fitness). */
export const COACH_BILLING_REGION = "us-central1";
export const BILLING_TIMEZONE = "America/Argentina/Buenos_Aires";
const BILLING_UTC_OFFSET_HOURS = -3;

export const COACH_BILLING_STATUSES = ["pendiente", "cobrado", "exento"] as const;
export type CoachBillingStatus = (typeof COACH_BILLING_STATUSES)[number];

export function isCoachBillingStatus(value: unknown): value is CoachBillingStatus {
  return typeof value === "string" && (COACH_BILLING_STATUSES as readonly string[]).includes(value);
}

// ── meses ────────────────────────────────────────────────────────────────────────

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isBillingMonth(value: unknown): value is string {
  return typeof value === "string" && MONTH_RE.test(value);
}

/** `month` + `n` meses (n puede ser negativo). */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** El mes civil de Buenos Aires del instante. */
export function billingMonthOf(at: Date): string {
  const local = new Date(at.getTime() + BILLING_UTC_OFFSET_HOURS * 3_600_000);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** El mes anterior a `month`; sin argumento, el último mes CERRADO (el que factura el cron). */
export function previousMonth(month?: string | Date): string {
  if (typeof month === "string") return addMonths(month, -1);
  return addMonths(billingMonthOf(month ?? new Date()), -1);
}

/** «diciembre de 2026» / «December 2026». Estable: se formatea en UTC. */
export function monthLabel(month: string, locale: string): string {
  if (!isBillingMonth(month)) return month;
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** El `?month=` de la página; sin valor válido (o futuro), el último mes cerrado. */
export function parseBillingMonthParam(value: unknown, now: Date = new Date()): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const current = billingMonthOf(now);
  if (isBillingMonth(raw) && raw <= current) return raw;
  return previousMonth(now);
}

/** Se puede recalcular hasta el mes en curso (vista parcial); nunca uno futuro — como el callable. */
export function canRecomputeMonth(month: string, now: Date = new Date()): boolean {
  return isBillingMonth(month) && month <= billingMonthOf(now);
}

export function billingDocId(coachId: string, month: string): string {
  return `${coachId}_${month}`;
}

/** `{coachId}_{YYYY-MM}`: lo único que aceptan las acciones como id de fila. */
export function isBillingDocId(id: unknown): id is string {
  return typeof id === "string" && /^[^/]+_\d{4}-(0[1-9]|1[0-2])$/.test(id) && !/^__.*__$/.test(id);
}

export function coachBillingCallableUrl(projectId: string, region: string = COACH_BILLING_REGION): string {
  return `https://${region}-${projectId}.cloudfunctions.net/${COACH_BILLING_FUNCTION}`;
}

/** Por qué falló «Recalcular mes» — la pantalla lo traduce con `billingAdmin.recompute.errors.*`. */
export const COACH_BILLING_RECOMPUTE_ERRORS = ["forbidden", "invalid_month", "unavailable", "generic"] as const;
export type CoachBillingRecomputeError = (typeof COACH_BILLING_RECOMPUTE_ERRORS)[number];

export function isCoachBillingRecomputeError(value: unknown): value is CoachBillingRecomputeError {
  return typeof value === "string" && (COACH_BILLING_RECOMPUTE_ERRORS as readonly string[]).includes(value);
}

/** El `error.status` del protocolo de callables (`PERMISSION_DENIED`, …) → motivo. */
export function classifyBillingCallableError(status: string | null | undefined): CoachBillingRecomputeError {
  const s = (status ?? "").toUpperCase().replace(/-/g, "_");
  if (s === "PERMISSION_DENIED" || s === "UNAUTHENTICATED") return "forbidden";
  if (s === "INVALID_ARGUMENT") return "invalid_month";
  if (s === "UNAVAILABLE" || s === "DEADLINE_EXCEEDED" || s === "NOT_FOUND") return "unavailable";
  return "generic";
}

// ── la fila ──────────────────────────────────────────────────────────────────────

export function toIsoMaybe(value: unknown): string | null {
  if (value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

const count = z.preprocess(
  (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined),
  z.number().int().nonnegative().optional(),
);

/** El doc tal como lo deja la function (+ los campos del admin). Tolerante: el wire manda. */
export const coachBillingDocSchema = z.object({
  coachId: z.string().min(1),
  month: z.string().regex(MONTH_RE),
  activeClients: count,
  activeClientIds: z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.length > 0) : []),
    z.array(z.string()),
  ),
  amountUsd: z.preprocess((v) => (typeof v === "number" && Number.isFinite(v) ? v : undefined), z.number().optional()),
  // Precios v2 (#649, 2026-12-13; function en gc-fitness #1832): los 3 primeros
  // gratis + USD 1 desde el 4.º. Los docs de antes traían `tier1Clients`/
  // `tier2Clients` (la regla vieja de tramos): se ignoran y el reparto queda null
  // (la tabla muestra «—») hasta que un recálculo escriba los campos nuevos.
  freeClients: count,
  paidClients: count,
  computedAt: z.unknown().optional(),
  status: z.preprocess((v) => (isCoachBillingStatus(v) ? v : "pendiente"), z.enum(COACH_BILLING_STATUSES)),
  paidAt: z.unknown().optional(),
  note: z.preprocess((v) => (typeof v === "string" && v.trim().length > 0 ? v : null), z.string().nullable()),
  updatedBy: z.preprocess((v) => (typeof v === "string" && v.length > 0 ? v : null), z.string().nullable()),
});

export interface CoachBillingRow {
  id: string;
  coachId: string;
  month: string;
  activeClients: number;
  activeClientIds: string[];
  amountUsd: number;
  /** Clientes activos que entran en los gratis (0–3). null = doc anterior a v2. */
  freeClients: number | null;
  /** Clientes activos que se cobran (desde el 4.º). null = doc anterior a v2. */
  paidClients: number | null;
  computedAtISO: string | null;
  status: CoachBillingStatus;
  paidAtISO: string | null;
  note: string | null;
  updatedBy: string | null;
}

/**
 * Doc → fila. Lo que la function omitió se rellena con la misma regla de precios
 * (`coach-pricing.ts`, gemela de la de functions) para no mostrar huecos; un doc
 * sin `coachId`/`month` válidos toma los del id. Devuelve null si no hay forma
 * de saber de qué coach y mes es.
 */
export function decodeCoachBillingRow(id: string, data: Record<string, unknown>): CoachBillingRow | null {
  const fromId = /^(.+)_(\d{4}-\d{2})$/.exec(id);
  const parsed = coachBillingDocSchema.safeParse({
    ...data,
    coachId: typeof data.coachId === "string" && data.coachId ? data.coachId : fromId?.[1],
    month: isBillingMonth(data.month) ? data.month : fromId?.[2],
  });
  if (!parsed.success) return null;
  const d = parsed.data;
  const activeClients = d.activeClients ?? d.activeClientIds.length;
  const freeClients = d.freeClients ?? null;
  const paidClients = d.paidClients ?? null;
  return {
    id,
    coachId: d.coachId,
    month: d.month,
    activeClients,
    activeClientIds: d.activeClientIds,
    amountUsd: d.amountUsd ?? coachMonthlyPriceUsd(activeClients),
    freeClients,
    paidClients,
    computedAtISO: toIsoMaybe(d.computedAt),
    status: d.status,
    paidAtISO: toIsoMaybe(d.paidAt),
    note: d.note,
    updatedBy: d.updatedBy,
  };
}

/** Lo que la página muestra: la fila + quién es el coach (de `/users`). */
export interface CoachBillingListRow extends CoachBillingRow {
  coachName: string;
  coachEmail: string;
}

export function sortBillingRows<T extends CoachBillingListRow>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      b.amountUsd - a.amountUsd ||
      (a.coachName || a.coachEmail || a.coachId).localeCompare(b.coachName || b.coachEmail || b.coachId),
  );
}

// ── entrada del admin ────────────────────────────────────────────────────────────

export const COACH_BILLING_NOTE_MAX = 500;

export const setCoachBillingStatusSchema = z.object({
  id: z.string().refine(isBillingDocId, "Fila de facturación inválida."),
  status: z.enum(COACH_BILLING_STATUSES, { message: "Estado de facturación inválido." }),
  /** undefined = no tocar la nota; "" = borrarla. */
  note: z
    .string()
    .max(COACH_BILLING_NOTE_MAX, `La nota no puede pasar de ${COACH_BILLING_NOTE_MAX} caracteres.`)
    .optional(),
});

export type SetCoachBillingStatusInput = z.infer<typeof setCoachBillingStatusSchema>;

// ── totales ──────────────────────────────────────────────────────────────────────

export interface CoachBillingTotals {
  /** Coaches con al menos un cliente activo. */
  coaches: number;
  activeClients: number;
  /** Suma de `amountUsd` del mes, todos los estados. */
  mrrUsd: number;
  cobradoUsd: number;
  pendienteUsd: number;
  exentoUsd: number;
  cobrados: number;
  pendientes: number;
  exentos: number;
}

export function billingTotals(rows: Pick<CoachBillingRow, "activeClients" | "amountUsd" | "status">[]): CoachBillingTotals {
  const t: CoachBillingTotals = {
    coaches: 0,
    activeClients: 0,
    mrrUsd: 0,
    cobradoUsd: 0,
    pendienteUsd: 0,
    exentoUsd: 0,
    cobrados: 0,
    pendientes: 0,
    exentos: 0,
  };
  for (const r of rows) {
    if (r.activeClients > 0) t.coaches += 1;
    t.activeClients += r.activeClients;
    t.mrrUsd += r.amountUsd;
    if (r.status === "cobrado") {
      t.cobradoUsd += r.amountUsd;
      t.cobrados += 1;
    } else if (r.status === "exento") {
      t.exentoUsd += r.amountUsd;
      t.exentos += 1;
    } else {
      t.pendienteUsd += r.amountUsd;
      // Una fila que bajó a 0 clientes no es algo que cobrar.
      if (r.amountUsd > 0) t.pendientes += 1;
    }
  }
  return t;
}

// ── CSV ──────────────────────────────────────────────────────────────────────────

export const COACH_BILLING_CSV_COLUMNS = [
  "month",
  "coach_id",
  "coach_name",
  "coach_email",
  "active_clients",
  "free_clients",
  "paid_clients",
  "amount_usd",
  "status",
  "paid_at",
  "note",
  "computed_at",
] as const;

/** Con BOM y CRLF para que Excel lea los acentos; `csvCell` escapa fórmulas (como pagos y el CRM). */
export function buildCoachBillingCsv(rows: CoachBillingListRow[]): string {
  const lines = [COACH_BILLING_CSV_COLUMNS.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.month,
        r.coachId,
        r.coachName,
        r.coachEmail,
        r.activeClients,
        r.freeClients ?? "",
        r.paidClients ?? "",
        r.amountUsd,
        r.status,
        r.paidAtISO ?? "",
        r.note ?? "",
        r.computedAtISO ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

export function coachBillingCsvFilename(month: string): string {
  return `corvo-facturacion-coaches-${month}.csv`;
}
