// coach-crm-templates.test.ts — plantillas de WhatsApp/email del CRM y sus links (#584).
// La regla de precios se interpola desde coach-pricing: si cambia la tarifa, este
// test es el que se pone rojo antes de que salga un mensaje con el precio viejo.

import { coachMonthlyPriceUsd } from "@/lib/gc-fitness/coach-pricing";
import {
  emailTemplate,
  mailtoUrl,
  pricingRuleSentence,
  whatsappTemplate,
  whatsappUrl,
} from "@/lib/gc-fitness/coach-crm-templates";

describe("pricingRuleSentence", () => {
  it("states the v2 rule (USD 1, first 3 free) in both languages, derived from coach-pricing", () => {
    expect(pricingRuleSentence("es")).toBe("USD 1 por cliente activo por mes, los primeros 3 gratis");
    expect(pricingRuleSentence("en")).toBe("USD 1 per active client per month, the first 3 free");
    expect(coachMonthlyPriceUsd(3)).toBe(0);
    expect(coachMonthlyPriceUsd(5) - coachMonthlyPriceUsd(4)).toBe(1);
  });
});

describe("whatsappTemplate", () => {
  it("greets by first name, mentions the brand, the rule and the estimate", () => {
    const text = whatsappTemplate("es", { name: "Ana Pérez", brand: "Studio AP", clientsEstimate: 12, sender: "Manu" });
    expect(text).toContain("Hola Ana!");
    expect(text).toContain("Studio AP");
    expect(text).toContain("Soy Manu de Corvo");
    expect(text).toContain("USD 1 por cliente activo por mes, los primeros 3 gratis");
    expect(text).toContain("Con 12 clientes te saldría USD 9 al mes.");
  });

  it("degrades without name / brand / estimate / sender", () => {
    const text = whatsappTemplate("en", { name: "", brand: null, clientsEstimate: null, sender: null });
    expect(text.startsWith("Hi! I'm from the team at Corvo")).toBe(true);
    expect(text).not.toContain("undefined");
    expect(text).not.toContain("a month.");
    expect(text).toContain("USD 1 per active client per month, the first 3 free");
  });
});

describe("emailTemplate", () => {
  it("builds subject + body in es", () => {
    const mail = emailTemplate("es", { name: "Ana Pérez", brand: "Studio AP", clientsEstimate: 25, sender: "Manu" });
    expect(mail.subject).toBe("Corvo para los clientes de Studio AP");
    expect(mail.body).toContain("Hola Ana,");
    expect(mail.body).toContain("Con 25 clientes te saldría USD 22 al mes.");
    expect(mail.body).toContain("tus primeros 3 clientes son gratis y sin plazo");
    expect(mail.body.endsWith("Saludos,\nManu")).toBe(true);
  });

  it("builds subject + body in en without a brand", () => {
    const mail = emailTemplate("en", { name: "Ana", brand: null });
    expect(mail.subject).toBe("Corvo for your clients");
    expect(mail.body).toContain("Hi Ana,");
    expect(mail.body).toContain("The Corvo team");
  });
});

describe("links", () => {
  it("wa.me drops the + and encodes the text", () => {
    const url = whatsappUrl("+5491155555555", "Hola Ana! ¿Te muestro?");
    expect(url.startsWith("https://wa.me/5491155555555?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toBe("Hola Ana! ¿Te muestro?");
  });

  it("mailto carries subject and body encoded", () => {
    const url = mailtoUrl("ana@example.com", { subject: "Corvo & vos", body: "Hola\n\nChau" });
    expect(url).toBe("mailto:ana%40example.com?subject=Corvo%20%26%20vos&body=Hola%0A%0AChau");
  });
});
