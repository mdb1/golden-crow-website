// coach-crm-sender.ts — quién firma los mensajes del CRM de coaches (#584).
//
// Server-only (Admin SDK), NO `"use server"`: es un helper de las páginas, no una action.
// El mensaje dice «Soy <nombre> de Corvo»; el nombre sale del display name de Firebase
// Auth (la cuenta de Google del admin: «Manu Herrera» → «Manu»). Si no hay o falla la
// lectura, cae al heurístico del email (`coachCrmSenderName`, sin dígitos). El email solo
// no alcanza: un local-part como `manuherrera8` daba «Soy Manuherrera8 de Corvo».

import "server-only";

import { gcFitnessAuth } from "@/lib/firebase/gc-fitness-admin";

import { coachCrmSenderName } from "./coach-crm-contact-plan";

export type CoachCrmSenderLookup = (uid: string) => Promise<{ displayName?: string | null }>;

const defaultLookup: CoachCrmSenderLookup = (uid) => gcFitnessAuth().getUser(uid);

export async function resolveCoachCrmSenderName(
  admin: { uid: string; email: string },
  getUser: CoachCrmSenderLookup = defaultLookup,
): Promise<string> {
  try {
    const user = await getUser(admin.uid);
    const first = user.displayName?.trim().split(/\s+/)[0];
    if (first) return first;
  } catch {
    // Sin nombre de Auth: el heurístico del email alcanza para firmar.
  }
  return coachCrmSenderName(admin.email) ?? admin.email;
}
