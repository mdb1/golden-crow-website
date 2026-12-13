// POST /api/gc-fitness/public/coach-lead — el formulario «Quiero Corvo para mis
// clientes» del sitio (golden-crow-website#585, épica #580).
//
// PÚBLICA: la llama `fetch` desde goldencrowvs.com (otro origen), sin sesión. Por eso
// es una route handler y no un Server Action (un Server Action sólo lo invoca una
// página de este mismo deploy, y su ID rota con cada build). No pasa por el
// middleware: `src/proxy.ts` sólo matchea `/api/gc-fitness/{login,logout}` debajo
// de `/api/gc-fitness/*`.
//
// Lo que la protege, en orden:
//   1. `Origin` en el allowlist (`COACH_LEAD_ALLOWED_ORIGINS`) → si no, 403. También
//      responde el preflight CORS (`OPTIONS`).
//   2. Rate limit por IP: 5 envíos cada 10 min, ventana deslizante EN MEMORIA de la
//      instancia (ver `createSlidingWindowLimiter`: por instancia, se pierde en cold
//      start) → 429.
//   3. Body JSON ≤ 16 KB, zod (`coachLeadFormSchema` + el zod del CRM) y al menos un
//      canal de contacto → 400 `{ error }`.
//   4. Honeypot `website`: si viene completo responde `{ ok: true }` SIN escribir ni
//      mandar nada — al bot no se le dice que lo descubrimos.
//
// Después: crea el lead (`source: formulario`, `status: nuevo`, seguimiento mañana,
// actividad «Llegó por el formulario del sitio» con el mensaje) o, si ya estaba, le
// suma la actividad; y avisa por mail (SMTP de #970) a `GC_FITNESS_CRM_INBOX_TO`
// (fallback `GC_FITNESS_HEALTH_DIGEST_TO`). Un mail que falla NO falla el envío: el
// lead ya quedó en el CRM.

import { NextResponse } from "next/server";

import { gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";
import {
  buildCoachLeadMail,
  clientIp,
  COACH_LEAD_MAX_BODY_BYTES,
  COACH_LEAD_RATE_LIMIT,
  coachLeadFormSchema,
  coachLeadInboxRecipients,
  createSlidingWindowLimiter,
  isAllowedCoachLeadOrigin,
  isHoneypotFilled,
  toCoachCrmLeadInput,
} from "@/lib/gc-fitness/coach-lead-form";
import { intakeCoachLead } from "@/lib/gc-fitness/coach-lead-intake";
import { sendMail } from "@/lib/gc-fitness/email/smtp";

// Una route sólo exporta los campos de Next.js: todo helper vive en coach-lead-form.ts.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limiter = createSlidingWindowLimiter(COACH_LEAD_RATE_LIMIT);

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(origin: string | null, body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: origin ? corsHeaders(origin) : { Vary: "Origin" },
  });
}

export async function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  if (!isAllowedCoachLeadOrigin(origin)) return new NextResponse(null, { status: 403, headers: { Vary: "Origin" } });
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}

export async function POST(request: Request) {
  const rawOrigin = request.headers.get("origin");
  if (!isAllowedCoachLeadOrigin(rawOrigin)) return reply(null, { error: "Origin not allowed" }, 403);
  const origin = rawOrigin;

  if (!limiter.hit(clientIp(request.headers))) {
    return reply(origin, { error: "Too many requests" }, 429);
  }

  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > COACH_LEAD_MAX_BODY_BYTES) {
    return reply(origin, { error: "Payload too large" }, 413);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return reply(origin, { error: "Invalid JSON" }, 400);
  }
  const form = coachLeadFormSchema.safeParse(json);
  if (!form.success) return reply(origin, { error: "Datos inválidos." }, 400);
  if (isHoneypotFilled(form.data)) return reply(origin, { ok: true });

  const recipients = coachLeadInboxRecipients(process.env);
  const now = new Date();
  const mapped = toCoachCrmLeadInput(form.data, { owner: recipients[0] ?? null, now });
  if (!mapped.ok) return reply(origin, { error: mapped.error }, 400);

  let intake;
  try {
    intake = await intakeCoachLead(gcFitnessFirestore(), {
      input: mapped.input,
      message: mapped.message,
      locale: form.data.locale,
      fallbackOwner: recipients[0] ?? "",
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[coach-lead] write failed:", err instanceof Error ? err.message : String(err));
    return reply(origin, { error: "No pudimos guardar tu mensaje." }, 500);
  }

  if (recipients.length > 0) {
    const mail = buildCoachLeadMail({
      input: mapped.input,
      message: mapped.message,
      locale: form.data.locale,
      leadUrl: `${new URL(request.url).origin}/gc-fitness/admin/crm/${intake.leadId}`,
      duplicate: intake.duplicate,
    });
    const results = await Promise.all(
      recipients.map((to) => sendMail({ to, ...mail, ...(mapped.input.email ? { replyTo: mapped.input.email } : {}) })),
    );
    const failed = results.filter((r) => !r.ok && r.reason === "failed");
    if (failed.length > 0) {
      // eslint-disable-next-line no-console
      console.error(`[coach-lead] ${failed.length}/${results.length} inbox mail(s) failed for lead ${intake.leadId}`);
    }
  }

  return reply(origin, { ok: true });
}
