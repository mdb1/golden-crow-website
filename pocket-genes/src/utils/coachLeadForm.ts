// coachLeadForm.ts — la parte pura del formulario «Quiero Corvo para mis clientes»
// (golden-crow-website#585). La importan el componente (build) y su <script> (navegador),
// igual que la calculadora importa `coachPricing.ts`; los tests la ejercen con node:test.
//
// El backoffice valida todo de nuevo (zod + los normalizadores del CRM): esto sólo
// evita un viaje inútil y elige qué mensaje mostrar.

import type { Lang } from '../i18n/ui';

/** Host del backoffice de Corvo (el panel de coaches). */
export const CORVO_BACKOFFICE_URL = 'https://fit.goldencrowvs.com';
export const COACH_LEAD_PATH = '/api/gc-fitness/public/coach-lead';

/** `PUBLIC_CORVO_BACKOFFICE_URL` (p. ej. `http://localhost:3001` contra un backoffice local) o producción. */
export function coachLeadEndpoint(base: string | undefined | null): string {
  const root = (base && base.trim()) || CORVO_BACKOFFICE_URL;
  return `${root.replace(/\/+$/, '')}${COACH_LEAD_PATH}`;
}

export const COACH_LEAD_FIELDS = ['name', 'instagram', 'whatsapp', 'email', 'clientsEstimate', 'city', 'message', 'website'] as const;
export type CoachLeadField = (typeof COACH_LEAD_FIELDS)[number];

export interface CoachLeadPayload {
  name: string;
  instagram: string;
  whatsapp: string;
  email: string;
  clientsEstimate: number | null;
  city: string;
  message: string;
  locale: Lang;
  /** Honeypot: viaja tal cual; una persona lo deja vacío. */
  website: string;
}

/** Los valores crudos del formulario → el body JSON de la ruta. */
export function buildCoachLeadPayload(values: Partial<Record<CoachLeadField, unknown>>, locale: Lang): CoachLeadPayload {
  const text = (k: CoachLeadField) => (typeof values[k] === 'string' ? (values[k] as string).trim() : '');
  const rawClients = text('clientsEstimate');
  const clients = rawClients === '' ? null : Number(rawClients);
  return {
    name: text('name'),
    instagram: text('instagram'),
    whatsapp: text('whatsapp'),
    email: text('email'),
    clientsEstimate: clients !== null && Number.isInteger(clients) && clients >= 0 ? clients : null,
    city: text('city'),
    message: text('message'),
    locale,
    website: typeof values.website === 'string' ? values.website : '',
  };
}

export type CoachLeadProblem = 'name' | 'contact' | null;

/** Lo mínimo que el backoffice exige: nombre y al menos un canal de contacto. */
export function coachLeadProblem(payload: CoachLeadPayload): CoachLeadProblem {
  if (!payload.name) return 'name';
  if (!payload.instagram && !payload.whatsapp && !payload.email) return 'contact';
  return null;
}

export type CoachLeadOutcome = 'success' | 'invalid' | 'rateLimited' | 'error';

/** Status HTTP de la ruta → qué mensaje mostrar. `null` = la red falló. */
export function coachLeadOutcome(status: number | null): CoachLeadOutcome {
  if (status !== null && status >= 200 && status < 300) return 'success';
  if (status === 400 || status === 413) return 'invalid';
  if (status === 429) return 'rateLimited';
  return 'error';
}
