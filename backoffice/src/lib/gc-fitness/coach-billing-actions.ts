"use server";

// coach-billing-actions.ts — facturación mensual de coaches en el admin de Corvo
// (golden-crow-website#586, épica #580).
//
// Sólo admin (`getCurrentAdmin()` en cada export), Admin SDK. Sólo se exportan
// funciones `async` (#785); lo puro (zod, meses, totales, CSV) vive en
// `coach-billing-model.ts`.
//
// ## Quién escribe qué en `coach_billing_months/{coachId}_{YYYY-MM}`
//
// Los números son de la function de gc-fitness `computeCoachBilling` (#1812): acá
// NUNCA se escriben. «Recalcular mes» llama al callable desplegado por HTTPS con el
// ID token del propio admin (el callable exige el claim `admin`) — mismo patrón que
// `coachWeeklySummary` / `analyzeCoachBilling`. Lo único que escribe este archivo es
// `status`, `paidAt`, `note`, `updatedBy`, `updatedAt` (`setBillingStatus`), que un
// recálculo nunca pisa.
//
// ## Lecturas
//
// La lista es UNA query (`where month == M`, índice simple automático) + un
// `users/{coachId}` por fila para el nombre/email (en paralelo; `getAll` falla en
// silencio en Vercel, ver memoria del proyecto). Son decenas de coaches.
//
// ## Errores
//
// Como el CRM: `listBillingMonth`, `loadBillingHomeSummary` y `setBillingStatus`
// LANZAN (la página / los wrappers de `app/gc-fitness/admin/billing/actions.ts`
// convierten); las que llama un componente cliente directo (`recomputeBillingMonth`,
// `exportBillingCsv`) DEVUELVEN `ActionResult` (#1104).

import { FieldValue } from "firebase-admin/firestore";

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { toActionFailure, type ActionResult } from "./action-result";
import { getCurrentAdmin, getCurrentAdminIdToken } from "./auth-helpers";
import {
  billingTotals,
  buildCoachBillingCsv,
  canRecomputeMonth,
  classifyBillingCallableError,
  coachBillingCallableUrl,
  coachBillingCsvFilename,
  decodeCoachBillingRow,
  isBillingMonth,
  previousMonth,
  setCoachBillingStatusSchema,
  sortBillingRows,
  type CoachBillingListRow,
  type CoachBillingRecomputeError,
  type CoachBillingRow,
  type CoachBillingStatus,
  type CoachBillingTotals,
} from "./coach-billing-model";
import { FirestoreCollections } from "./collections";

const BILLING = FirestoreCollections.coachBillingMonths;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers (no exportados)
// ─────────────────────────────────────────────────────────────────────────────

async function loadMonthRows(db: FirebaseFirestore.Firestore, month: string): Promise<CoachBillingListRow[]> {
  const snap = await db.collection(BILLING).where("month", "==", month).get();
  const rows = snap.docs
    .map((d) => decodeCoachBillingRow(d.id, (d.data() ?? {}) as Record<string, unknown>))
    .filter((r): r is CoachBillingRow => r !== null);
  const coachIds = Array.from(new Set(rows.map((r) => r.coachId)));
  const identities = new Map<string, { name: string; email: string }>();
  await Promise.all(
    coachIds.map(async (uid) => {
      const userSnap = await db.collection(FirestoreCollections.users).doc(uid).get().catch(() => null);
      const name = userSnap?.exists ? userSnap.get("displayName") : null;
      const email = userSnap?.exists ? userSnap.get("email") : null;
      identities.set(uid, {
        name: typeof name === "string" ? name.trim() : "",
        email: typeof email === "string" ? email.trim().toLowerCase() : "",
      });
    }),
  );
  return sortBillingRows(
    rows.map((r) => ({
      ...r,
      coachName: identities.get(r.coachId)?.name ?? "",
      coachEmail: identities.get(r.coachId)?.email ?? "",
    })),
  );
}

function assertMonth(month: unknown): asserts month is string {
  if (!isBillingMonth(month)) throw new Error("Mes inválido (YYYY-MM).");
}

// ─────────────────────────────────────────────────────────────────────────────
// Lectura
// ─────────────────────────────────────────────────────────────────────────────

export interface CoachBillingMonthResult {
  month: string;
  rows: CoachBillingListRow[];
  totals: CoachBillingTotals;
}

export async function listBillingMonth(month: string): Promise<CoachBillingMonthResult> {
  await getCurrentAdmin();
  assertMonth(month);
  const rows = await loadMonthRows(gcFitnessFirestore(), month);
  return { month, rows, totals: billingTotals(rows) };
}

export interface CoachBillingHomeSummary {
  /** El último mes cerrado (el que factura el cron del 1.º). */
  month: string;
  /** Hay filas: el mes ya se calculó. */
  computed: boolean;
  mrrUsd: number;
  pendientes: number;
  pendienteUsd: number;
}

/** La card «Facturación de coaches» del home del admin. */
export async function loadBillingHomeSummary(): Promise<CoachBillingHomeSummary> {
  await getCurrentAdmin();
  const month = previousMonth();
  const snap = await gcFitnessFirestore().collection(BILLING).where("month", "==", month).get();
  const rows = snap.docs
    .map((d) => decodeCoachBillingRow(d.id, (d.data() ?? {}) as Record<string, unknown>))
    .filter((r): r is CoachBillingRow => r !== null);
  const totals = billingTotals(rows);
  return {
    month,
    computed: rows.length > 0,
    mrrUsd: totals.mrrUsd,
    pendientes: totals.pendientes,
    pendienteUsd: totals.pendienteUsd,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mutaciones
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Cambia el estado de cobro de una fila. `paidAt` = ahora al pasar a `cobrado`
 * (se conserva si ya estaba cobrada: editar la nota no mueve la fecha de cobro),
 * null en cualquier otro estado. `note` undefined = no se toca; "" = se borra.
 * Nunca escribe los números (son de la function).
 */
export async function setBillingStatus(
  id: string,
  status: CoachBillingStatus,
  note?: string,
): Promise<{ ok: true; status: CoachBillingStatus }> {
  const admin = await getCurrentAdmin();
  const parsed = setCoachBillingStatusSchema.parse({ id, status, note });
  const db = gcFitnessFirestore();
  const ref = db.collection(BILLING).doc(parsed.id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("Esa fila de facturación no existe (¿el mes no se calculó?).");
  const before = snap.get("status");
  const keepPaidAt = parsed.status === "cobrado" && before === "cobrado" && snap.get("paidAt") != null;

  const patch: Record<string, unknown> = {
    status: parsed.status,
    updatedBy: admin.uid,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (!keepPaidAt) patch.paidAt = parsed.status === "cobrado" ? FieldValue.serverTimestamp() : null;
  if (parsed.note !== undefined) patch.note = parsed.note.trim().length > 0 ? parsed.note.trim() : null;
  await ref.update(patch);

  await db.collection(FirestoreCollections.adminOperations).add({
    actorUid: admin.uid,
    kind: "billing_status",
    mode: "execute",
    targetUid: snap.get("coachId") ?? parsed.id,
    status: "success",
    summary: { id: parsed.id, from: before ?? null, to: parsed.status },
    errorMessage: null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, status: parsed.status };
}

export interface CoachBillingRecomputeTotals {
  coaches: number;
  activeClients: number;
  amountUsd: number;
}

/**
 * «Recalcular mes» / «Calcular ahora»: el callable `computeCoachBilling`
 * (`{ month, dryRun: false }`) con el ID token del admin. Crea las filas que
 * falten como `pendiente` y en las existentes sólo actualiza los números.
 * Error = un motivo de `CoachBillingRecomputeError` (la pantalla lo traduce).
 */
export async function recomputeBillingMonth(
  month: string,
): Promise<ActionResult<{ month: string; totals: CoachBillingRecomputeTotals }>> {
  const fail = (error: CoachBillingRecomputeError) => ({ ok: false as const, error });
  try {
    await getCurrentAdmin();
  } catch {
    return fail("forbidden");
  }
  if (!canRecomputeMonth(month)) return fail("invalid_month");
  try {
    const { idToken } = await getCurrentAdminIdToken();
    const projectId = process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID;
    if (!projectId) return fail("generic");
    const response = await fetch(coachBillingCallableUrl(projectId), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ data: { month, dryRun: false } }),
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as {
      result?: { month?: unknown; totals?: Partial<CoachBillingRecomputeTotals> };
      error?: { status?: string };
    } | null;
    if (!response.ok || !body?.result) {
      const error = classifyBillingCallableError(body?.error?.status ?? (response.status === 404 ? "NOT_FOUND" : null));
      console.warn("[coach-billing] recompute failed", { month, httpStatus: response.status, status: body?.error?.status });
      return fail(error);
    }
    const totals = body.result.totals ?? {};
    return {
      ok: true,
      month,
      totals: {
        coaches: typeof totals.coaches === "number" ? totals.coaches : 0,
        activeClients: typeof totals.activeClients === "number" ? totals.activeClients : 0,
        amountUsd: typeof totals.amountUsd === "number" ? totals.amountUsd : 0,
      },
    };
  } catch (err) {
    if (err instanceof Error && err.message === "Forbidden") return fail("forbidden");
    console.warn("[coach-billing] recompute threw", err);
    return fail("unavailable");
  }
}

export async function exportBillingCsv(
  month: string,
): Promise<ActionResult<{ csv: string; filename: string; count: number }>> {
  try {
    await getCurrentAdmin();
    assertMonth(month);
    const rows = await loadMonthRows(gcFitnessFirestore(), month);
    return { ok: true, csv: buildCoachBillingCsv(rows), filename: coachBillingCsvFilename(month), count: rows.length };
  } catch (err) {
    return toActionFailure(err);
  }
}
