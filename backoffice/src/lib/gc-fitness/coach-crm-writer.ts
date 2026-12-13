// coach-crm-writer.ts — la escritura de `coach_crm_leads` que comparten el admin
// (`coach-crm-actions.ts`, #584) y el formulario público del sitio
// (`POST /api/gc-fitness/public/coach-lead`, #585).
//
// NO es un archivo `"use server"`: son funciones comunes del servidor (Admin SDK) que
// reciben la base y QUIÉN escribe (`CoachCrmActor`). La puerta — `getCurrentAdmin()`
// en las acciones, honeypot + rate limit + origen en la ruta pública — queda en cada
// llamador; acá no se decide quién puede, sólo cómo queda el doc.
//
// Lo que vive acá y en ningún otro lado:
// - la forma del doc del lead (`coachCrmLeadFields`: `estimatedMonthlyUsd` derivado,
//   `nextFollowUpAt` al mediodía UTC del día civil);
// - el dedupe por instagram / email / whatsapp (`findCoachCrmDuplicate`);
// - el alta (`createCoachLead`): lead en `nuevo` + su primera actividad.

import { randomUUID } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";

import {
  civilDateToFollowUpInstant,
  estimatedMonthlyUsd,
  type CoachCrmActivityType,
  type CoachCrmChannel,
  type CoachCrmLeadInput,
  type CoachCrmStatus,
} from "./coach-crm-model";
import { FirestoreCollections } from "./collections";

const LEADS = FirestoreCollections.coachCrmLeads;
const ACTIVITIES = FirestoreCollections.coachCrmActivities;

/** Quién escribe: un admin (`uid` + email) o el formulario público (`PUBLIC_FORM_ACTOR`). */
export interface CoachCrmActor {
  uid: string;
  email: string | null;
}

/** El autor de lo que entra por el formulario del sitio: no hay sesión, no hay email. */
export const PUBLIC_FORM_ACTOR: CoachCrmActor = { uid: "public-form", email: null };

export interface CoachCrmActivityInput {
  type: CoachCrmActivityType;
  channel?: CoachCrmChannel | null;
  fromStatus?: CoachCrmStatus | null;
  toStatus?: CoachCrmStatus | null;
  note?: string | null;
}

export function coachCrmLeadRef(db: FirebaseFirestore.Firestore, id: string) {
  return db.collection(LEADS).doc(id);
}

export function coachCrmActivityDoc(actor: CoachCrmActor, input: CoachCrmActivityInput): Record<string, unknown> {
  return {
    type: input.type,
    channel: input.channel ?? null,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    note: input.note && input.note.trim().length > 0 ? input.note.trim() : null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: actor.uid,
    createdByEmail: actor.email,
  };
}

export async function addCoachCrmActivity(
  db: FirebaseFirestore.Firestore,
  actor: CoachCrmActor,
  leadId: string,
  input: CoachCrmActivityInput,
): Promise<void> {
  await coachCrmLeadRef(db, leadId).collection(ACTIVITIES).doc(randomUUID()).set(coachCrmActivityDoc(actor, input));
}

/** Los campos editables → doc (sin los sellos). `estimatedMonthlyUsd` se deriva acá, siempre. */
export function coachCrmLeadFields(input: CoachCrmLeadInput, fallbackOwner: string): Record<string, unknown> {
  return {
    name: input.name,
    brand: input.brand,
    city: input.city,
    country: input.country,
    instagram: input.instagram,
    whatsapp: input.whatsapp,
    email: input.email,
    website: input.website,
    clientsEstimate: input.clientsEstimate,
    estimatedMonthlyUsd: estimatedMonthlyUsd(input.clientsEstimate),
    source: input.source,
    owner: input.owner ?? fallbackOwner,
    notes: input.notes,
    nextFollowUpAt: input.nextFollowUpOn ? civilDateToFollowUpInstant(input.nextFollowUpOn) : null,
  };
}

export type CoachCrmDuplicateField = "instagram" | "email" | "whatsapp";

/** Un lead existente que comparta instagram / email / whatsapp con `keys` (distinto de `excludeId`). */
export async function findCoachCrmDuplicate(
  db: FirebaseFirestore.Firestore,
  keys: { instagram: string | null; email: string | null; whatsapp: string | null },
  excludeId: string | null,
): Promise<{ id: string; field: CoachCrmDuplicateField } | null> {
  const checks: Array<[CoachCrmDuplicateField, string | null]> = [
    ["instagram", keys.instagram],
    ["email", keys.email],
    ["whatsapp", keys.whatsapp],
  ];
  for (const [field, value] of checks) {
    if (!value) continue;
    const snap = await db.collection(LEADS).where(field, "==", value).limit(2).get();
    const hit = snap.docs.find((d) => d.id !== excludeId);
    if (hit) return { id: hit.id, field };
  }
  return null;
}

export type CreateCoachLeadResult =
  | { created: true; id: string }
  | { created: false; duplicate: { id: string; field: CoachCrmDuplicateField } };

/**
 * El alta de un lead: si ya hay uno con el mismo instagram / email / whatsapp NO crea
 * nada y devuelve cuál (cada llamador decide: el admin lo muestra como error, el
 * formulario público le suma una actividad al existente). Si no, escribe el lead en
 * `nuevo` y su primera actividad (`activity`, por defecto `created → nuevo`).
 */
export async function createCoachLead(
  db: FirebaseFirestore.Firestore,
  args: {
    input: CoachCrmLeadInput;
    actor: CoachCrmActor;
    /** `owner` cuando el input no trae uno: el admin que lo crea, o el dueño por defecto del CRM. */
    fallbackOwner: string;
    activity?: CoachCrmActivityInput;
  },
): Promise<CreateCoachLeadResult> {
  const { input, actor, fallbackOwner } = args;
  const duplicate = await findCoachCrmDuplicate(db, input, null);
  if (duplicate) return { created: false, duplicate };
  const id = randomUUID();
  await coachCrmLeadRef(db, id).set({
    ...coachCrmLeadFields(input, fallbackOwner),
    status: "nuevo",
    lastContactAt: null,
    coachUid: null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: actor.uid,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actor.uid,
  });
  await addCoachCrmActivity(db, actor, id, args.activity ?? { type: "created", toStatus: "nuevo" });
  return { created: true, id };
}
