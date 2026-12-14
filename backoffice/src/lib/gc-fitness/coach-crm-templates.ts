// coach-crm-templates.ts — las plantillas de primer contacto del CRM de coaches (#584)
// y los links que las llevan: `wa.me`, `mailto:`, Instagram.
//
// Puro y SIN next-intl a propósito: la plantilla es un dato (se copia, se pega, se
// manda), no un rótulo de pantalla, y así se prueba sin catálogo. Viven acá las
// dos lenguas; la regla de precios se interpola desde `coach-pricing.ts` para que
// un cambio de tarifa no deje un texto viejo en el mensaje. Glosario (#1604): «cliente», no «alumno».

import { COACH_PRICE_PER_CLIENT_USD, FREE_CLIENTS_PER_COACH, coachMonthlyPriceUsd } from "./coach-pricing";

export type CoachCrmLocale = "es" | "en";

export interface CoachCrmTemplateVars {
  /** Nombre de la persona (ya con el formato que queremos saludar). */
  name: string;
  brand?: string | null;
  clientsEstimate?: number | null;
  /** Quién firma (nombre o email del admin). */
  sender?: string | null;
}

/** Tarifa en una frase, en la lengua pedida. Derivada: nunca escribirla a mano en un texto. */
export function pricingRuleSentence(locale: CoachCrmLocale): string {
  const free = FREE_CLIENTS_PER_COACH;
  const price = COACH_PRICE_PER_CLIENT_USD;
  return locale === "es"
    ? `USD ${price} por cliente activo por mes, los primeros ${free} gratis`
    : `USD ${price} per active client per month, the first ${free} free`;
}

function firstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  return trimmed.split(/\s+/)[0];
}

function estimateLine(locale: CoachCrmLocale, clientsEstimate: number | null | undefined): string {
  if (clientsEstimate === null || clientsEstimate === undefined || clientsEstimate <= 0) return "";
  const usd = coachMonthlyPriceUsd(clientsEstimate);
  return locale === "es"
    ? ` Con ${clientsEstimate} clientes te saldría USD ${usd} al mes.`
    : ` With ${clientsEstimate} clients that comes to USD ${usd} a month.`;
}

/** Mensaje corto para WhatsApp / DM de Instagram. */
export function whatsappTemplate(locale: CoachCrmLocale, vars: CoachCrmTemplateVars): string {
  const name = firstName(vars.name);
  const brand = vars.brand?.trim();
  const sender = vars.sender?.trim();
  if (locale === "es") {
    const hello = name ? `Hola ${name}!` : "Hola!";
    const about = brand ? ` Vi lo que hacés con ${brand} y me pareció muy bueno.` : "";
    return (
      `${hello}${about} Soy ${sender || "del equipo"} de Corvo, una app para coaches: ` +
      `armás rutinas, hábitos y nutrición para cada cliente desde la compu, y ellos entrenan y registran todo desde el celular o el reloj. ` +
      `Vos ves el progreso en tiempo real y hablás con cada uno por chat.\n\n` +
      `Precio: ${pricingRuleSentence("es")}, sin cargo fijo.${estimateLine("es", vars.clientsEstimate)}\n\n` +
      `¿Te muestro cómo funciona en 15 minutos?`
    );
  }
  const hello = name ? `Hi ${name}!` : "Hi!";
  const about = brand ? ` I saw what you're doing with ${brand} and really liked it.` : "";
  return (
    `${hello}${about} I'm ${sender || "from the team"} at Corvo, an app for coaches: ` +
    `you build workouts, habits and nutrition for each client from your computer, and they train and log everything from their phone or watch. ` +
    `You see progress in real time and chat with each of them.\n\n` +
    `Pricing: ${pricingRuleSentence("en")}, no fixed fee.${estimateLine("en", vars.clientsEstimate)}\n\n` +
    `Can I show you how it works in 15 minutes?`
  );
}

export interface EmailTemplate {
  subject: string;
  body: string;
}

/** Email de primer contacto, un poco más largo que el de WhatsApp. */
export function emailTemplate(locale: CoachCrmLocale, vars: CoachCrmTemplateVars): EmailTemplate {
  const name = firstName(vars.name);
  const brand = vars.brand?.trim();
  const sender = vars.sender?.trim();
  if (locale === "es") {
    return {
      subject: brand ? `Corvo para los clientes de ${brand}` : "Corvo para tus clientes",
      body:
        `${name ? `Hola ${name},` : "Hola,"}\n\n` +
        `${brand ? `Vi lo que hacés con ${brand} y te escribo porque creo que te puede servir. ` : ""}` +
        `Soy ${sender || "del equipo"} de Corvo, una app para coaches y sus clientes.\n\n` +
        `Qué hace:\n` +
        `• Armás rutinas, hábitos y planes de nutrición para cada cliente desde la compu.\n` +
        `• Ellos entrenan y registran series, pesos y hábitos desde el celular o el reloj (Apple Watch y Wear OS).\n` +
        `• Vos ves el progreso en tiempo real, con gráficos y récords, y hablás con cada uno por chat.\n` +
        `• Corvo también les responde dudas con IA, con tus rutinas como contexto.\n\n` +
        `Precio: ${pricingRuleSentence("es")}, sin cargo fijo ni permanencia.${estimateLine("es", vars.clientsEstimate)}\n\n` +
        `Si te interesa, te muestro cómo funciona en una llamada de 15 minutos. Para probarlo, tus primeros ${FREE_CLIENTS_PER_COACH} clientes son gratis y sin plazo.\n\n` +
        `Saludos,\n${sender || "Equipo Corvo"}`,
    };
  }
  return {
    subject: brand ? `Corvo for ${brand}'s clients` : "Corvo for your clients",
    body:
      `${name ? `Hi ${name},` : "Hi,"}\n\n` +
      `${brand ? `I saw what you're doing with ${brand} and I'm writing because I think this can help. ` : ""}` +
      `I'm ${sender || "from the team"} at Corvo, an app for coaches and their clients.\n\n` +
      `What it does:\n` +
      `• You build workouts, habits and nutrition plans for each client from your computer.\n` +
      `• They train and log sets, weights and habits from their phone or watch (Apple Watch and Wear OS).\n` +
      `• You see progress in real time, with charts and records, and chat with each of them.\n` +
      `• Corvo also answers their questions with AI, using your programming as context.\n\n` +
      `Pricing: ${pricingRuleSentence("en")}, no fixed fee and no lock-in.${estimateLine("en", vars.clientsEstimate)}\n\n` +
      `If you're interested, I can show you how it works in a 15-minute call. To try it, your first ${FREE_CLIENTS_PER_COACH} clients are free with no time limit.\n\n` +
      `Best,\n${sender || "The Corvo team"}`,
  };
}

/** `https://wa.me/<dígitos>?text=<mensaje>` — wa.me no acepta el `+`. */
export function whatsappUrl(e164: string, text: string): string {
  const digits = e164.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function mailtoUrl(email: string, template: EmailTemplate): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(template.subject)}&body=${encodeURIComponent(template.body)}`;
}
