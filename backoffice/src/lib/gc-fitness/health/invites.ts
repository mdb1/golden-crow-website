import "server-only";

// Admin health dashboard (#566) — the invite-mail flow, read from the marker
// both senders already write (`deliverClientInvite` in functions AND in the
// backoffice): `inviteEmailStatus` + `inviteEmailLastAttemptAt` on the
// pre-created mirror (`user_mirror`) or on the user doc once the account
// exists. No new logging needed; a single-field range query per collection.

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { FirestoreCollections } from "../collections";

export interface InviteCounts {
  sent: number;
  skipped: number;
  failed: number;
}

export function tallyInviteStatuses(statuses: Array<unknown>): InviteCounts {
  const out: InviteCounts = { sent: 0, skipped: 0, failed: 0 };
  for (const s of statuses) {
    if (s === "sent" || s === "skipped" || s === "failed") out[s] += 1;
  }
  return out;
}

export async function fetchInviteCounts(range: { startMs: number; endMs: number }): Promise<InviteCounts> {
  const db = gcFitnessFirestore();
  const start = new Date(range.startMs);
  const end = new Date(range.endMs);
  const collections = [FirestoreCollections.userMirror, FirestoreCollections.users];
  const snaps = await Promise.all(
    collections.map((c) =>
      db
        .collection(c)
        .where("inviteEmailLastAttemptAt", ">=", start)
        .where("inviteEmailLastAttemptAt", "<", end)
        .select("inviteEmailStatus")
        .get(),
    ),
  );
  return tallyInviteStatuses(snaps.flatMap((s) => s.docs.map((d) => d.get("inviteEmailStatus"))));
}
