"use server";

// actions.ts — los wrappers FormData → acción del CRM de coaches (#584).
//
// #382: exports con nombre (nunca closures inline «use server»), así cada acción
// conserva su ID entre deploys. #498: la lib LANZA, acá se devuelve `ActionResult`
// para que el error llegue legible al browser de producción. Sólo `async` (#785).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toActionFailure, type ActionResult } from "@/lib/gc-fitness/action-result";
import {
  addCoachCrmNote,
  convertCoachCrmLeadToCoach,
  createCoachCrmLead,
  logCoachCrmContact,
  setCoachCrmFollowUp,
  setCoachCrmLeadStatus,
  updateCoachCrmLead,
} from "@/lib/gc-fitness/coach-crm-actions";

const ROUTE = "/gc-fitness/admin/crm";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function leadInputFromForm(formData: FormData) {
  return {
    name: text(formData, "name"),
    brand: text(formData, "brand"),
    city: text(formData, "city"),
    country: text(formData, "country"),
    instagram: text(formData, "instagram"),
    whatsapp: text(formData, "whatsapp"),
    email: text(formData, "email"),
    website: text(formData, "website"),
    clientsEstimate: text(formData, "clientsEstimate"),
    source: text(formData, "source") || "otro",
    owner: text(formData, "owner"),
    notes: text(formData, "notes"),
    nextFollowUpOn: text(formData, "nextFollowUpOn"),
  };
}

function revalidateLead(id: string) {
  revalidatePath(ROUTE);
  revalidatePath(`${ROUTE}/${id}`);
  revalidatePath("/gc-fitness/admin");
}

export async function createLeadAction(formData: FormData): Promise<ActionResult> {
  let id: string;
  try {
    ({ id } = await createCoachCrmLead(leadInputFromForm(formData)));
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_create&ok=1`);
}

export async function updateLeadAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id");
  try {
    await updateCoachCrmLead(id, leadInputFromForm(formData));
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_update&ok=1`);
}

export async function setStatusAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id");
  const status = text(formData, "status");
  try {
    await setCoachCrmLeadStatus({ id, status, note: text(formData, "note") || undefined });
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_status_${status}&ok=1`);
}

export async function addNoteAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id");
  try {
    await addCoachCrmNote({ id, note: text(formData, "note") });
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_note&ok=1`);
}

export async function logContactAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id");
  const channel = text(formData, "channel");
  try {
    await logCoachCrmContact({ id, channel, note: text(formData, "note") || undefined });
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_contact_${channel}&ok=1`);
}

/**
 * Lo usa el diálogo «Contactar» (lista y ficha): registra el contacto SIN navegar —
 * desde la lista, el redirect a la ficha sacaría al admin de los 172 leads que está
 * recorriendo. Devuelve el estado nuevo; el cliente hace `router.refresh()`.
 */
export async function logContactInlineAction(formData: FormData): Promise<ActionResult<{ status: string }>> {
  const id = text(formData, "id");
  const channel = text(formData, "channel");
  let status: string;
  try {
    ({ status } = await logCoachCrmContact({ id, channel, note: text(formData, "note") || undefined }));
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  return { ok: true, status };
}

export async function setFollowUpAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id");
  const clear = text(formData, "clear") === "1";
  try {
    await setCoachCrmFollowUp({ id, nextFollowUpOn: clear ? "" : text(formData, "nextFollowUpOn") });
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_follow_up&ok=1`);
}

export async function convertToCoachAction(formData: FormData): Promise<ActionResult> {
  const id = text(formData, "id");
  try {
    await convertCoachCrmLeadToCoach({ id });
  } catch (err) {
    return toActionFailure(err);
  }
  revalidateLead(id);
  redirect(`${ROUTE}/${id}?op=crm_convert&ok=1`);
}
