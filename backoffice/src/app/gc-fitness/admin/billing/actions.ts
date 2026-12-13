"use server";

// actions.ts — el wrapper FormData → acción de la facturación de coaches (#586).
//
// #382: export con nombre (nunca una closure inline «use server»), así la acción
// conserva su ID entre deploys. #498: la lib LANZA, acá se devuelve `ActionResult`
// para que el error llegue legible al browser de producción. Sólo `async` (#785).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toActionFailure, type ActionResult } from "@/lib/gc-fitness/action-result";
import { setBillingStatus } from "@/lib/gc-fitness/coach-billing-actions";
import type { CoachBillingStatus } from "@/lib/gc-fitness/coach-billing-model";

const ROUTE = "/gc-fitness/admin/billing";

function text(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  return typeof v === "string" ? v : null;
}

export async function setBillingStatusAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id") ?? "";
  const status = (text(formData, "status") ?? "") as CoachBillingStatus;
  const month = text(formData, "month") ?? "";
  // La nota viaja siempre (precargada con la actual): vacía = borrarla. Ausente = no tocar.
  const note = text(formData, "note");
  try {
    await setBillingStatus(id, status, note ?? undefined);
  } catch (err) {
    return toActionFailure(err);
  }
  revalidatePath(ROUTE);
  revalidatePath("/gc-fitness/admin");
  const coachId = id.replace(/_\d{4}-\d{2}$/, "");
  redirect(
    `${ROUTE}?month=${encodeURIComponent(month)}&coach=${encodeURIComponent(coachId)}&op=billing_${encodeURIComponent(status)}&ok=1`,
  );
}
