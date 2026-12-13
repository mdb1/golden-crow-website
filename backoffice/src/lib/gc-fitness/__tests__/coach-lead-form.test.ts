// coach-lead-form.test.ts — las piezas puras del formulario público (#585): el
// limitador en memoria, la IP, el allowlist de orígenes, el body → input del CRM y el
// mail interno (escapado: el nombre y el mensaje son texto de un desconocido).

import {
  buildCoachLeadMail,
  clientIp,
  coachLeadInboxRecipients,
  createSlidingWindowLimiter,
  isAllowedCoachLeadOrigin,
  toCoachCrmLeadInput,
} from "@/lib/gc-fitness/coach-lead-form";

describe("createSlidingWindowLimiter", () => {
  it("allows max hits per window per key and slides", () => {
    const l = createSlidingWindowLimiter({ max: 2, windowMs: 1000 });
    expect(l.hit("a", 0)).toBe(true);
    expect(l.hit("a", 100)).toBe(true);
    expect(l.hit("a", 200)).toBe(false);
    expect(l.hit("b", 200)).toBe(true);
    expect(l.hit("a", 1001)).toBe(true); // el de t=0 salió de la ventana
    expect(l.hit("a", 1050)).toBe(false);
  });

  it("caps the number of tracked keys (evicts the least recently used)", () => {
    const l = createSlidingWindowLimiter({ max: 1, windowMs: 10_000, maxKeys: 2 });
    l.hit("a", 0);
    l.hit("b", 1);
    l.hit("c", 2); // expulsa a "a"
    expect(l.hit("a", 3)).toBe(true);
  });
});

it("clientIp prefers x-real-ip, then the first x-forwarded-for hop", () => {
  expect(clientIp(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
  expect(clientIp(new Headers({ "x-forwarded-for": " 2.2.2.2 , 3.3.3.3" }))).toBe("2.2.2.2");
  expect(clientIp(new Headers())).toBe("unknown");
});

it("origin allowlist", () => {
  expect(isAllowedCoachLeadOrigin("https://goldencrowvs.com")).toBe(true);
  expect(isAllowedCoachLeadOrigin("http://localhost:4321")).toBe(true);
  expect(isAllowedCoachLeadOrigin("https://goldencrowvs.com.evil.example")).toBe(false);
  expect(isAllowedCoachLeadOrigin(null)).toBe(false);
});

it("inbox recipients: CRM inbox first, digest recipients as fallback", () => {
  expect(coachLeadInboxRecipients({ GC_FITNESS_CRM_INBOX_TO: "a@x.com, b@x.com", GC_FITNESS_HEALTH_DIGEST_TO: "o@x.com" })).toEqual(["a@x.com", "b@x.com"]);
  expect(coachLeadInboxRecipients({ GC_FITNESS_CRM_INBOX_TO: " ", GC_FITNESS_HEALTH_DIGEST_TO: "o@x.com" })).toEqual(["o@x.com"]);
  expect(coachLeadInboxRecipients({})).toEqual([]);
});

describe("toCoachCrmLeadInput", () => {
  const now = new Date("2026-12-31T02:00:00.000Z"); // 30/12 23:00 en Buenos Aires
  it("follow-up = tomorrow in Buenos Aires, not in UTC", () => {
    const r = toCoachCrmLeadInput({ name: "X", email: "x@example.com", locale: "es" }, { owner: null, now });
    expect(r.ok && r.input.nextFollowUpOn).toBe("2026-12-31");
  });
  it("requires one contact channel", () => {
    const r = toCoachCrmLeadInput({ name: "X", locale: "es" }, { owner: null, now });
    expect(r).toEqual({ ok: false, error: expect.stringContaining("contacto") });
  });
  it("blank message → null; long message is capped", () => {
    const blank = toCoachCrmLeadInput({ name: "X", email: "x@example.com", message: "   ", locale: "es" }, { owner: null, now });
    expect(blank.ok && blank.message).toBeNull();
    const long = toCoachCrmLeadInput({ name: "X", email: "x@example.com", message: "y".repeat(3000), locale: "es" }, { owner: null, now });
    expect(long.ok && long.message?.length).toBe(2000);
  });
});

it("the mail escapes stranger-supplied text in the HTML part", () => {
  const r = toCoachCrmLeadInput({ name: "<b>Eve</b>", email: "eve@example.com", locale: "es" }, { owner: null, now: new Date() });
  if (!r.ok) throw new Error(r.error);
  const mail = buildCoachLeadMail({ input: r.input, message: "<script>x</script>", locale: "es", leadUrl: "https://fit.example/gc-fitness/admin/crm/1", duplicate: false });
  expect(mail.html).not.toContain("<script>");
  expect(mail.html).not.toContain("<b>Eve</b>");
  expect(mail.html).toContain("&lt;script&gt;");
  expect(mail.text).toContain("<b>Eve</b>"); // el texto plano va tal cual
});
