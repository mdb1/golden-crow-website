// GET /api/gc-fitness/admin/health-digest — the daily red-tile digest (gc-fitness#1765).
//
// Called by the Vercel cron in `vercel.json` (`0 12 * * *` UTC = 09:00 Buenos Aires).
// Vercel sends `Authorization: Bearer ${CRON_SECRET}` on its own once the env var exists;
// anything else is a 401. Loads the 24 h window of the health board, and mails ONE digest
// to each address in `GC_FITNESS_HEALTH_DIGEST_TO` (comma-separated) only when a tile or
// an endpoint is red or a source did not answer. Nothing red → `{skipped}`, no mail.
//
// Disabled is a first-class state (same as email/smtp.ts): without `CRON_SECRET` or
// without recipients the route answers 503 `{skipped: "disabled"}` and does nothing, so
// previews and local dev never mail anyone. Both env vars are a human step in Vercel.
//
// Not behind the trainer-session middleware: `src/proxy.ts` matches only
// `/api/gc-fitness/{login,logout}` under `/api/gc-fitness/*`, so this route is reached
// unauthenticated by the cron and guards itself with the secret.

import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { sendMail } from "@/lib/gc-fitness/email/smtp";
import { buildHealthDigest, DIGEST_WINDOW, parseRecipients } from "@/lib/gc-fitness/health/digest";
import { loadHealthDashboard } from "@/lib/gc-fitness/health/load-health";

// A route file may only export the Next.js route fields: helpers live in health/digest.ts.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Nine Google reads behind `Promise.allSettled` plus SMTP: well under this, but not a 10 s job.
export const maxDuration = 60;

function bearerMatches(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header ?? "");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ skipped: "disabled", missing: "CRON_SECRET" }, { status: 503 });
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const recipients = parseRecipients(process.env.GC_FITNESS_HEALTH_DIGEST_TO);
  if (recipients.length === 0) {
    return NextResponse.json({ skipped: "disabled", missing: "GC_FITNESS_HEALTH_DIGEST_TO" }, { status: 503 });
  }

  let digest;
  try {
    const data = await loadHealthDashboard(DIGEST_WINDOW);
    digest = buildHealthDigest(data, { baseUrl: new URL(request.url).origin });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // eslint-disable-next-line no-console
    console.error("[health-digest] load failed:", message);
    return NextResponse.json({ error: "load failed", message }, { status: 500 });
  }
  if (!digest) return NextResponse.json({ skipped: "nothing-to-report" });

  const results = await Promise.all(recipients.map((to) => sendMail({ to, subject: digest.subject, text: digest.text, html: digest.html })));
  if (results.every((r) => !r.ok && r.reason === "disabled")) {
    return NextResponse.json({ skipped: "smtp-disabled", red: digest.redCount }, { status: 503 });
  }
  const sent = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).map((r) => (r.reason === "failed" ? r.detail : r.reason));
  if (failed.length) {
    // eslint-disable-next-line no-console
    console.error("[health-digest] some sends failed:", failed.join(" | "));
  }
  return NextResponse.json({ sent, failed: failed.length, red: digest.redCount });
}
