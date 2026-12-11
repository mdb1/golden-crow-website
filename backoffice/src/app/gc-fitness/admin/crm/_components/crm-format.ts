// crm-format.ts — formato de fechas y dinero del CRM (#584). Puro, sin React.

import { civilDateFormat } from "@/lib/gc-fitness/civil-date";

/** Día civil `AAAA-MM-DD` del instante en la zona del admin (estable entre locales). */
export function crmDay(iso: string | null, timeZone: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return civilDateFormat(d, timeZone);
}

/** Fecha y hora cortas en la zona del admin, en el idioma de la pantalla. */
export function crmDateTime(iso: string | null, timeZone: string, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(d);
}

export function crmUsd(value: number | null): string {
  if (value === null) return "—";
  return `USD ${value}`;
}

/** El valor que hay que precargar en un `<input type="date">`. */
export function crmDateInputValue(iso: string | null): string {
  if (!iso) return "";
  // El instante guardado es mediodía UTC del día civil elegido (coach-crm-model).
  return iso.slice(0, 10);
}
