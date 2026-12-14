"use server";

// coach-plans-actions.ts — el cupo de clientes por coach en el admin de Corvo
// (golden-crow-website#650, épica #580).
//
// Sólo admin (`getCurrentAdmin()` en cada export), Admin SDK. Sólo se exportan
// funciones `async` (#785); lo puro (zod, cupo efectivo, conteo) vive en
// `coach-plans-model.ts` y las lecturas en `coach-plans.ts`.
//
// Como la facturación (`coach-billing-actions.ts`): estas funciones LANZAN y el
// wrapper FormData de `app/gc-fitness/admin/billing/actions.ts` lo convierte en
// `ActionResult` para que el error llegue legible al browser de producción (#1104).
//
// Escribe `coach_plans/{coachId}` `{ maxClients, updatedAt, updatedBy, note? }` y
// deja una fila en `admin_operations` (`kind: "coach_plan"`), igual que el cambio de
// estado de cobro. El Admin SDK rechaza `undefined`: la nota va por spread.

import { FieldValue } from "firebase-admin/firestore";

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { getCurrentAdmin } from "./auth-helpers";
import { setCoachMaxClientsSchema, type CoachPlanRow } from "./coach-plans-model";
import { loadCoachPlanRows } from "./coach-plans";
import { FirestoreCollections } from "./collections";

/** La tabla «Cupos de coaches» de `/gc-fitness/admin/billing?tab=coaches`. */
export async function listCoachPlansForAdmin(): Promise<CoachPlanRow[]> {
  await getCurrentAdmin();
  return loadCoachPlanRows(gcFitnessFirestore());
}

/**
 * Fija el cupo de un coach. `note` undefined = no tocar la nota; "" = borrarla.
 * No valida contra los clientes que ya tiene: bajar el cupo por debajo de lo usado
 * no desvincula a nadie, sólo impide sumar más (la tabla lo muestra en el tope).
 */
export async function setCoachMaxClients(input: {
  coachId: string;
  maxClients: number;
  note?: string;
}): Promise<{ ok: true; coachId: string; maxClients: number }> {
  const admin = await getCurrentAdmin();
  const parsed = setCoachMaxClientsSchema.parse(input);
  const db = gcFitnessFirestore();
  const ref = db.collection(FirestoreCollections.coachPlans).doc(parsed.coachId);
  const before = await ref.get();
  const previous = before.exists ? before.get("maxClients") : null;

  const note = parsed.note === undefined ? undefined : parsed.note.trim();
  await ref.set(
    {
      maxClients: parsed.maxClients,
      updatedBy: admin.uid,
      updatedAt: FieldValue.serverTimestamp(),
      ...(note === undefined ? {} : { note: note.length > 0 ? note : FieldValue.delete() }),
    },
    { merge: true },
  );

  await db.collection(FirestoreCollections.adminOperations).add({
    actorUid: admin.uid,
    kind: "coach_plan",
    mode: "execute",
    targetUid: parsed.coachId,
    status: "success",
    summary: {
      coachId: parsed.coachId,
      from: typeof previous === "number" ? previous : null,
      to: parsed.maxClients,
    },
    errorMessage: null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, coachId: parsed.coachId, maxClients: parsed.maxClients };
}
