// coach-crm-contact-plan.test.ts — «Qué hacer con este lead» (#584): prioridad del canal,
// idioma por país, links y el contenido del mensaje.

import {
  coachCrmContactMessageText,
  coachCrmLeadLocale,
  coachCrmSenderName,
  recommendCoachCrmContact,
  type CoachCrmContactLead,
} from "@/lib/gc-fitness/coach-crm-contact-plan";

function lead(overrides: Partial<CoachCrmContactLead> = {}): CoachCrmContactLead {
  return {
    name: "Ana Pérez",
    brand: null,
    clientsEstimate: null,
    country: "Argentina",
    whatsapp: null,
    instagram: null,
    email: null,
    website: null,
    ...overrides,
  };
}

const ALL = { whatsapp: "+5491155555555", instagram: "ana.fit", email: "ana@fit.com", website: "https://anafit.com" };

describe("channel priority", () => {
  it("WhatsApp first, then Instagram, Email, website as alternatives in that order", () => {
    const plan = recommendCoachCrmContact(lead(ALL), "manu@goldencrowvs.com");
    expect(plan.channel).toBe("whatsapp");
    expect(plan.alternatives.map((o) => o.channel)).toEqual(["instagram", "email", "website"]);
    expect(plan.url).toBe(plan.primary?.url);
  });

  it("Instagram when there is no WhatsApp", () => {
    const plan = recommendCoachCrmContact(lead({ instagram: "ana.fit", email: "ana@fit.com" }));
    expect(plan.channel).toBe("instagram");
    expect(plan.alternatives.map((o) => o.channel)).toEqual(["email"]);
  });

  it("Email when there is only an email (and a website)", () => {
    const plan = recommendCoachCrmContact(lead({ email: "ana@fit.com", website: "https://anafit.com" }));
    expect(plan.channel).toBe("email");
    expect(plan.alternatives.map((o) => o.channel)).toEqual(["website"]);
  });

  it("website only: recommends finding the contact there, logged via a channel picked later", () => {
    const plan = recommendCoachCrmContact(lead({ website: "https://anafit.com" }));
    expect(plan.channel).toBe("website");
    expect(plan.url).toBe("https://anafit.com");
    expect(plan.primary?.logChannel).toBeNull();
    expect(plan.alternatives).toEqual([]);
  });

  it("nothing at all: no channel, no url, but the message is still there", () => {
    const plan = recommendCoachCrmContact(lead());
    expect(plan.channel).toBeNull();
    expect(plan.primary).toBeNull();
    expect(plan.url).toBeNull();
    expect(plan.message.kind).toBe("text");
    expect(plan.message.kind === "text" && plan.message.text).toContain("Hola Ana!");
  });

  it("each option logs with its own channel", () => {
    const plan = recommendCoachCrmContact(lead(ALL));
    expect([plan.primary, ...plan.alternatives].map((o) => o?.logChannel)).toEqual(["whatsapp", "instagram", "email", null]);
  });
});

describe("locale rule", () => {
  it.each([
    "Estados Unidos",
    "EEUU",
    "EE.UU.",
    "USA",
    "United States",
    "Reino Unido",
    "UK",
    "United Kingdom",
    "Canadá",
    "Canada",
    "Australia",
    "Irlanda",
    "Ireland",
    "  estados   unidos ",
  ])("%s → English", (country) => {
    expect(coachCrmLeadLocale(country)).toBe("en");
  });

  it.each(["Argentina", "México", "España", "Uruguay", "Brasil", "", null, undefined])("%s → Spanish", (country) => {
    expect(coachCrmLeadLocale(country)).toBe("es");
  });

  it("an English-speaking lead gets the English template", () => {
    const plan = recommendCoachCrmContact(lead({ country: "Canadá", whatsapp: "+14165550000" }), "manu@x.com");
    expect(plan.locale).toBe("en");
    expect(plan.message.kind === "text" && plan.message.text).toMatch(/^Hi Ana! I'm Manu at Corvo/);
  });
});

describe("URLs", () => {
  it("WhatsApp: wa.me without the + and the message url-encoded", () => {
    const plan = recommendCoachCrmContact(lead({ whatsapp: "+5491155555555" }));
    expect(plan.url).toMatch(/^https:\/\/wa\.me\/5491155555555\?text=/);
    const text = new URL(plan.url as string).searchParams.get("text");
    expect(text).toBe(plan.message.kind === "text" ? plan.message.text : null);
  });

  it("Instagram: the profile (a DM cannot be prefilled), with the same chat message to copy", () => {
    const plan = recommendCoachCrmContact(lead({ instagram: "ana.fit" }));
    expect(plan.url).toBe("https://www.instagram.com/ana.fit/");
    expect(plan.primary?.target).toBe("@ana.fit");
    expect(plan.message.kind).toBe("text");
  });

  it("Email: mailto with subject and body", () => {
    const plan = recommendCoachCrmContact(lead({ email: "ana@fit.com", brand: "Studio AP" }));
    expect(plan.message.kind).toBe("email");
    const url = new URL(plan.url as string);
    expect(url.protocol).toBe("mailto:");
    expect(decodeURIComponent(url.pathname)).toBe("ana@fit.com");
    expect(url.searchParams.get("subject")).toBe("Corvo para los clientes de Studio AP");
    expect(url.searchParams.get("body")).toContain("Hola Ana,");
  });
});

describe("message content", () => {
  it("with brand and estimate: names the brand, the price for that many clients and the sender", () => {
    const plan = recommendCoachCrmContact(lead({ whatsapp: "+5491155555555", brand: "Studio AP", clientsEstimate: 12 }), "manu.b@goldencrowvs.com");
    const text = plan.message.kind === "text" ? plan.message.text : "";
    expect(text).toContain("Hola Ana!");
    expect(text).toContain("Vi lo que hacés con Studio AP");
    expect(text).toContain("Soy Manu de Corvo");
    expect(text).toContain("Con 12 clientes te saldría USD 9 al mes.");
  });

  it("without brand or estimate: neither sentence appears", () => {
    const plan = recommendCoachCrmContact(lead({ whatsapp: "+5491155555555" }));
    const text = plan.message.kind === "text" ? plan.message.text : "";
    expect(text).not.toContain("Vi lo que hacés");
    expect(text).not.toContain("te saldría");
    expect(text).toContain("Soy del equipo de Corvo");
  });

  it("email in English, signed by the admin", () => {
    const plan = recommendCoachCrmContact(lead({ email: "ana@fit.com", country: "USA", clientsEstimate: 25 }), "manu@x.com");
    expect(plan.message).toMatchObject({ kind: "email", subject: "Corvo for your clients" });
    const body = plan.message.kind === "email" ? plan.message.body : "";
    expect(body).toContain("Hi Ana,");
    expect(body).toContain("With 25 clients that comes to USD 22 a month.");
    expect(body).toMatch(/Best,\nManu$/);
  });

  it("copy text: the chat message as is, the email with its subject line", () => {
    expect(coachCrmContactMessageText({ kind: "text", text: "hola" }, "es")).toBe("hola");
    expect(coachCrmContactMessageText({ kind: "email", subject: "S", body: "B" }, "es")).toBe("Asunto: S\n\nB");
    expect(coachCrmContactMessageText({ kind: "email", subject: "S", body: "B" }, "en")).toBe("Subject: S\n\nB");
  });
});

describe("coachCrmSenderName", () => {
  it.each([
    ["manu@goldencrowvs.com", "Manu"],
    ["manu.bustos@x.com", "Manu"],
    ["FEDE_B@x.com", "Fede"],
    ["manuherrera8@gmail.com", "Manuherrera"],
    ["123.ana@x.com", "Ana"],
    ["42@x.com", null],
    ["Manuel", "Manuel"],
    ["", null],
    [null, null],
  ])("%s → %s", (input, expected) => {
    expect(coachCrmSenderName(input)).toBe(expected);
  });
});
