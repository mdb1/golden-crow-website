// coach-plans.ts — lecturas del cupo de clientes por coach (golden-crow-website#650)
// con el Admin SDK. NO es un archivo `"use server"`: son funciones comunes que llaman
// un Server Component, una server action ya autenticada (`provisionClient`, la
// puerta del cupo) o `coach-plans-actions.ts`. No hacen chequeo de sesión: quien
// llama ya sabe de qué coach habla (el uid sale de SU sesión, nunca del input).
//
// Lo puro (cupo efectivo, conteo, zod) vive en `coach-plans-model.ts`.

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import {
  coachClientUsage,
  countClientsByCoach,
  countClientsForCoach,
  decodeCoachPlan,
  effectiveMaxClients,
  sortCoachPlanRows,
  type CoachClientUsage,
  type CoachCountMirrorDoc,
  type CoachCountUserDoc,
  type CoachPlan,
  type CoachPlanRow,
} from "./coach-plans-model";
import { FirestoreCollections } from "./collections";

type Db = FirebaseFirestore.Firestore;

function userDoc(d: FirebaseFirestore.QueryDocumentSnapshot): CoachCountUserDoc {
  return {
    id: d.id,
    coachId: d.get("coachId"),
    role: d.get("role"),
    email: d.get("email"),
    deleted: d.get("deleted"),
    disabled: d.get("disabled"),
  };
}

function mirrorDoc(d: FirebaseFirestore.QueryDocumentSnapshot): CoachCountMirrorDoc {
  return { id: d.id, coachId: d.get("coachId"), email: d.get("email") };
}

/** `coach_plans/{coachId}` decodificado, o null si no hay plan (rige el default de 3). */
export async function readCoachPlan(coachId: string, db: Db = gcFitnessFirestore()): Promise<CoachPlan | null> {
  const snap = await db.collection(FirestoreCollections.coachPlans).doc(coachId).get();
  return snap.exists ? decodeCoachPlan(coachId, (snap.data() ?? {}) as Record<string, unknown>) : null;
}

/**
 * Cuántos lugares del cupo ocupa hoy el coach y cuántos tiene. Tres lecturas en
 * paralelo: sus clientes, sus invitaciones pendientes y su plan. Es lo que muestra
 * «X de Y clientes» en `/clients` y lo que consulta la puerta de `provisionClient`,
 * así la pantalla y el rechazo cuentan lo mismo.
 */
export async function readCoachClientUsage(coachId: string, db: Db = gcFitnessFirestore()): Promise<CoachClientUsage> {
  const [usersSnap, mirrorSnap, plan] = await Promise.all([
    db
      .collection(FirestoreCollections.users)
      .where("coachId", "==", coachId)
      .select("coachId", "role", "email", "deleted", "disabled")
      .get(),
    db.collection(FirestoreCollections.userMirror).where("coachId", "==", coachId).select("coachId", "email").get(),
    readCoachPlan(coachId, db),
  ]);
  const { linked, pending } = countClientsForCoach(coachId, usersSnap.docs.map(userDoc), mirrorSnap.docs.map(mirrorDoc));
  return coachClientUsage({ linked, pending, max: effectiveMaxClients(plan) });
}

/**
 * La tabla «Cupos de coaches» del admin: todos los coaches (rol `trainer` sin borrar,
 * más cualquier uid que tenga clientes, invitaciones o un plan — así aparece también
 * el admin que hace de coach), con vinculados, pendientes y cupo. Cuatro queries
 * proyectadas para todo el sistema + un `users/{uid}` por coach sin rol trainer.
 */
export async function loadCoachPlanRows(db: Db = gcFitnessFirestore()): Promise<CoachPlanRow[]> {
  const [trainersSnap, clientsSnap, mirrorSnap, plansSnap] = await Promise.all([
    db.collection(FirestoreCollections.users).where("role", "==", "trainer").select("email", "displayName", "deleted").get(),
    db
      .collection(FirestoreCollections.users)
      .where("role", "==", "client")
      .select("coachId", "role", "email", "deleted", "disabled")
      .get(),
    db.collection(FirestoreCollections.userMirror).select("coachId", "email").get(),
    db.collection(FirestoreCollections.coachPlans).get(),
  ]);

  const identities = new Map<string, { name: string; email: string }>();
  const identity = (d: { get: (f: string) => unknown }) => {
    const name = d.get("displayName");
    const email = d.get("email");
    return {
      name: typeof name === "string" ? name.trim() : "",
      email: typeof email === "string" ? email.trim().toLowerCase() : "",
    };
  };
  for (const d of trainersSnap.docs) {
    if (d.get("deleted") === true) continue;
    identities.set(d.id, identity(d));
  }

  const counts = countClientsByCoach(clientsSnap.docs.map(userDoc), mirrorSnap.docs.map(mirrorDoc));
  const plans = new Map<string, CoachPlan>();
  for (const d of plansSnap.docs) {
    const plan = decodeCoachPlan(d.id, (d.data() ?? {}) as Record<string, unknown>);
    if (plan) plans.set(d.id, plan);
  }

  const coachIds = new Set<string>([...identities.keys(), ...counts.keys(), ...plans.keys()]);
  const missing = Array.from(coachIds).filter((uid) => !identities.has(uid));
  // Uno por uno en paralelo: `getAll` falla en silencio en Vercel (memoria del proyecto).
  await Promise.all(
    missing.map(async (uid) => {
      const snap = await db.collection(FirestoreCollections.users).doc(uid).get().catch(() => null);
      identities.set(uid, snap?.exists ? identity(snap) : { name: "", email: "" });
    }),
  );

  const rows: CoachPlanRow[] = Array.from(coachIds).map((coachId) => {
    const c = counts.get(coachId) ?? { linked: 0, pending: 0 };
    const plan = plans.get(coachId) ?? null;
    const usage = coachClientUsage({ linked: c.linked, pending: c.pending, max: effectiveMaxClients(plan) });
    const who = identities.get(coachId) ?? { name: "", email: "" };
    return {
      coachId,
      coachName: who.name,
      coachEmail: who.email,
      linked: usage.linked,
      pending: usage.pending,
      used: usage.used,
      max: usage.max,
      hasPlan: plan !== null,
      atCap: usage.atCap,
      note: plan?.note ?? null,
      updatedAtISO: plan?.updatedAtISO ?? null,
    };
  });
  return sortCoachPlanRows(rows);
}
