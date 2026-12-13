// __tests__/coach-lead.route.test.ts — POST /api/gc-fitness/public/coach-lead (#585).
//
// El formulario público del sitio. Pinned: el allowlist de `Origin` (y el preflight
// CORS), que un body inválido / sin contacto es 400 y NO escribe ni manda nada, que el
// honeypot finge éxito sin escribir, el rate limit por IP (5 cada 10 min), y el camino
// feliz: lo que recibe el writer (source formulario, nuevo, seguimiento mañana) y el
// mail al inbox del CRM con el fallback al del digest.

const mockIntake = jest.fn();
const mockSend = jest.fn();
jest.mock("@/lib/gc-fitness/coach-lead-intake", () => ({ intakeCoachLead: (...a: unknown[]) => mockIntake(...a) }));
jest.mock("@/lib/gc-fitness/email/smtp", () => ({ sendMail: (...a: unknown[]) => mockSend(...a) }));
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({ gcFitnessFirestore: () => ({ fake: "db" }) }));

import { OPTIONS, POST } from "@/app/api/gc-fitness/public/coach-lead/route";

const ENV = { ...process.env };
const URL_ = "https://fit.example/api/gc-fitness/public/coach-lead";
const SITE = "https://goldencrowvs.com";
// 2026-12-13 15:00Z = 12:00 en Buenos Aires → seguimiento el 14.
const NOW = new Date("2026-12-13T15:00:00.000Z");

let ipSeq = 0;
function post(body: unknown, opts: { origin?: string | null; ip?: string; raw?: string } = {}): Request {
  const headers: Record<string, string> = { "content-type": "application/json", "x-real-ip": opts.ip ?? `10.0.0.${++ipSeq}` };
  if (opts.origin !== null) headers.origin = opts.origin ?? SITE;
  return new Request(URL_, { method: "POST", headers, body: opts.raw ?? JSON.stringify(body) });
}

const VALID = {
  name: "  Laura   Gómez ",
  instagram: "@Laura.Fit",
  whatsapp: "",
  email: "Laura@Example.com",
  clientsEstimate: "14",
  city: "Rosario",
  message: "Tengo 14 clientes y uso planillas.",
  locale: "es",
  website: "",
};

beforeEach(() => {
  mockIntake.mockReset();
  mockSend.mockReset();
  process.env = { ...ENV, GC_FITNESS_CRM_INBOX_TO: "crm@example.com, socio@example.com" };
  delete process.env.GC_FITNESS_HEALTH_DIGEST_TO;
  mockIntake.mockResolvedValue({ leadId: "lead-1", duplicate: false });
  mockSend.mockResolvedValue({ ok: true });
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate", "setTimeout", "setInterval", "queueMicrotask"] });
});

afterEach(() => jest.useRealTimers());
afterAll(() => {
  process.env = ENV;
});

describe("origin + CORS", () => {
  it("preflight from the site → 204 with CORS headers", async () => {
    const res = await OPTIONS(new Request(URL_, { method: "OPTIONS", headers: { origin: SITE } }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(SITE);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
    expect(res.headers.get("access-control-allow-headers")).toContain("Content-Type");
  });

  it("preflight from astro dev is allowed too", async () => {
    const res = await OPTIONS(new Request(URL_, { method: "OPTIONS", headers: { origin: "http://localhost:4321" } }));
    expect(res.status).toBe(204);
  });

  it.each([["another site", "https://evil.example"], ["no Origin header", null]])(
    "%s → 403, nothing written or sent",
    async (_label, origin) => {
      const res = await POST(post(VALID, { origin }));
      expect(res.status).toBe(403);
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
      expect(mockIntake).not.toHaveBeenCalled();
      expect(mockSend).not.toHaveBeenCalled();
    },
  );

  it("preflight from another site → 403", async () => {
    const res = await OPTIONS(new Request(URL_, { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(res.status).toBe(403);
  });
});

describe("validation", () => {
  it.each([
    ["empty body", {}],
    ["no name", { ...VALID, name: "   " }],
    ["no contact channel at all", { ...VALID, instagram: "", whatsapp: "", email: "" }],
    ["invalid email", { ...VALID, instagram: "", email: "not-an-email" }],
    ["negative clients", { ...VALID, clientsEstimate: -3 }],
    ["unknown locale", { ...VALID, locale: "fr" }],
  ])("%s → 400 { error }, nothing written or sent", async (_label, body) => {
    const res = await POST(post(body));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(typeof json.error).toBe("string");
    expect(res.headers.get("access-control-allow-origin")).toBe(SITE);
    expect(mockIntake).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("invalid JSON → 400", async () => {
    const res = await POST(post(null, { raw: "{nope" }));
    expect(res.status).toBe(400);
  });

  it("body over 16 KB → 413", async () => {
    const res = await POST(post({ ...VALID, message: "x".repeat(17 * 1024) }));
    expect(res.status).toBe(413);
    expect(mockIntake).not.toHaveBeenCalled();
  });

  it("WhatsApp alone is enough as a contact", async () => {
    const res = await POST(post({ name: "Juan", whatsapp: "11 5555-5555", locale: "es" }));
    expect(res.status).toBe(200);
    expect(mockIntake.mock.calls[0][1].input).toMatchObject({ whatsapp: "+541155555555", instagram: null, email: null });
  });
});

describe("honeypot", () => {
  it("filled → 200 { ok: true } but NOTHING written or sent", async () => {
    const res = await POST(post({ ...VALID, website: "https://spam.example" }));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(mockIntake).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });
});

describe("rate limit", () => {
  it("the 6th request from one IP inside 10 min → 429; another IP still passes; after the window it passes again", async () => {
    const ip = "203.0.113.7";
    for (let i = 0; i < 5; i++) {
      expect((await POST(post(VALID, { ip }))).status).toBe(200);
    }
    const blocked = await POST(post(VALID, { ip }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("access-control-allow-origin")).toBe(SITE);
    expect(mockIntake).toHaveBeenCalledTimes(5);

    expect((await POST(post(VALID, { ip: "203.0.113.8" }))).status).toBe(200);

    jest.setSystemTime(new Date(NOW.getTime() + 10 * 60 * 1000 + 1));
    expect((await POST(post(VALID, { ip }))).status).toBe(200);
  });

  it("uses the first x-forwarded-for hop when there is no x-real-ip", async () => {
    const mk = () =>
      new Request(URL_, {
        method: "POST",
        headers: { origin: SITE, "content-type": "application/json", "x-forwarded-for": "198.51.100.9, 10.0.0.1" },
        body: JSON.stringify(VALID),
      });
    for (let i = 0; i < 5; i++) await POST(mk());
    expect((await POST(mk())).status).toBe(429);
  });
});

describe("happy path", () => {
  it("creates the lead as formulario / nuevo / follow-up tomorrow and mails every inbox recipient", async () => {
    const res = await POST(post(VALID));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(res.headers.get("access-control-allow-origin")).toBe(SITE);

    expect(mockIntake).toHaveBeenCalledTimes(1);
    const [db, args] = mockIntake.mock.calls[0];
    expect(db).toEqual({ fake: "db" });
    expect(args).toMatchObject({
      message: "Tengo 14 clientes y uso planillas.",
      locale: "es",
      fallbackOwner: "crm@example.com",
      input: {
        name: "Laura Gómez",
        instagram: "laura.fit",
        email: "laura@example.com",
        whatsapp: null,
        clientsEstimate: 14,
        city: "Rosario",
        source: "formulario",
        owner: "crm@example.com",
        nextFollowUpOn: "2026-12-14",
      },
    });

    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend.mock.calls.map((c) => c[0].to)).toEqual(["crm@example.com", "socio@example.com"]);
    const mail = mockSend.mock.calls[0][0];
    expect(mail.subject).toContain("Laura Gómez");
    expect(mail.replyTo).toBe("laura@example.com");
    expect(mail.text).toContain("https://fit.example/gc-fitness/admin/crm/lead-1");
    expect(mail.text).toContain("Tengo 14 clientes y uso planillas.");
    expect(mail.html).toContain("@laura.fit");
  });

  it("falls back to GC_FITNESS_HEALTH_DIGEST_TO when the CRM inbox is not set", async () => {
    delete process.env.GC_FITNESS_CRM_INBOX_TO;
    process.env.GC_FITNESS_HEALTH_DIGEST_TO = "owner@example.com";
    await POST(post(VALID));
    expect(mockIntake.mock.calls[0][1].fallbackOwner).toBe("owner@example.com");
    expect(mockSend.mock.calls.map((c) => c[0].to)).toEqual(["owner@example.com"]);
  });

  it("no recipients configured → the lead is still saved, no mail attempted", async () => {
    delete process.env.GC_FITNESS_CRM_INBOX_TO;
    const res = await POST(post(VALID));
    expect(res.status).toBe(200);
    expect(mockIntake).toHaveBeenCalledTimes(1);
    expect(mockIntake.mock.calls[0][1].input.owner).toBeNull();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("a failing mail does not fail the submission (the lead is already in the CRM)", async () => {
    mockSend.mockResolvedValue({ ok: false, reason: "failed", detail: "535" });
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(post(VALID));
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("a duplicate lead says so in the mail subject", async () => {
    mockIntake.mockResolvedValue({ leadId: "lead-old", duplicate: true });
    await POST(post(VALID));
    expect(mockSend.mock.calls[0][0].subject).toContain("volvió a escribir");
    expect(mockSend.mock.calls[0][0].text).toContain("/gc-fitness/admin/crm/lead-old");
  });

  it("a failing write → 500 { error }, no mail", async () => {
    mockIntake.mockRejectedValue(new Error("boom"));
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(post(VALID));
    expect(res.status).toBe(500);
    expect(typeof (await res.json()).error).toBe("string");
    expect(mockSend).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
