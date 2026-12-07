import "server-only";

import { gcFitnessAdminApp } from "@/lib/firebase/gc-fitness-admin";

/**
 * Bearer token for Google Cloud APIs (Monitoring, Logging) minted from the
 * SAME service account the Admin SDK uses — no second credential to rotate.
 * firebase-admin requests `cloud-platform` scope, which covers both APIs; the
 * account needs `roles/monitoring.viewer` + `roles/logging.viewer` on the
 * project (granted 2026-12-07, #566).
 */
export async function googleAccessToken(): Promise<string> {
  const credential = gcFitnessAdminApp().options.credential;
  if (!credential) throw new Error("gc-fitness-admin: no credential on the admin app");
  const { access_token } = await credential.getAccessToken();
  return access_token;
}

export function gcFitnessProjectId(): string {
  const id = process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID;
  if (!id) throw new Error("NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID is not set");
  return id;
}
