// coach-lead-intake.ts — lo que hace el formulario público del sitio con un envío ya
// validado (golden-crow-website#585): crear el lead del CRM o, si ese coach ya estaba
// (mismo instagram / email / whatsapp), sumarle una actividad al existente en vez de
// duplicarlo. Las dos ramas escriben con `coach-crm-writer.ts` — el mismo código que
// el alta del admin —, con `PUBLIC_FORM_ACTOR` como autor.
//
// No es un archivo `"use server"` y no se importa desde el cliente: lo llama sólo la
// route handler `POST /api/gc-fitness/public/coach-lead`.

import { FieldValue } from "firebase-admin/firestore";

import type { CoachCrmLeadInput } from "./coach-crm-model";
import { addCoachCrmActivity, coachCrmLeadRef, createCoachLead, PUBLIC_FORM_ACTOR } from "./coach-crm-writer";
import { coachLeadActivityNote } from "./coach-lead-form";

export interface CoachLeadIntakeResult {
  leadId: string;
  duplicate: boolean;
}

export async function intakeCoachLead(
  db: FirebaseFirestore.Firestore,
  args: { input: CoachCrmLeadInput; message: string | null; locale: "es" | "en"; fallbackOwner: string },
): Promise<CoachLeadIntakeResult> {
  const { input, message, locale } = args;
  const result = await createCoachLead(db, {
    input,
    actor: PUBLIC_FORM_ACTOR,
    fallbackOwner: args.fallbackOwner,
    activity: { type: "created", toStatus: "nuevo", note: coachLeadActivityNote(message, { duplicate: false, locale }) },
  });
  if (result.created) return { leadId: result.id, duplicate: false };

  // Ya estaba: NO se pisa nada del lead (estado, dueño, seguimiento son del admin);
  // queda la actividad con el mensaje y sube a la cima de la lista por `updatedAt`.
  const leadId = result.duplicate.id;
  await addCoachCrmActivity(db, PUBLIC_FORM_ACTOR, leadId, {
    type: "note",
    note: coachLeadActivityNote(message, { duplicate: true, locale }),
  });
  await coachCrmLeadRef(db, leadId).update({
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: PUBLIC_FORM_ACTOR.uid,
  });
  return { leadId, duplicate: true };
}
