// gcFitnessCoachLeadForm.ts — el copy es/en del formulario «Quiero Corvo para mis
// clientes» (golden-crow-website#585) que se muestra en la landing de coaches y en la
// página de precios. Los dos idiomas tienen exactamente las mismas claves (test unitario).

import type { Lang } from '../i18n/ui';

export interface CoachLeadFormCopy {
  /** Ancla de la sección (`#quiero-corvo` / `#get-corvo`). */
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  labels: {
    name: string;
    instagram: string;
    whatsapp: string;
    email: string;
    clientsEstimate: string;
    city: string;
    message: string;
  };
  placeholders: {
    name: string;
    instagram: string;
    whatsapp: string;
    email: string;
    clientsEstimate: string;
    city: string;
    message: string;
  };
  contactHint: string;
  optional: string;
  submit: string;
  sending: string;
  /** Etiqueta del honeypot, para lectores de pantalla que igual lo lleguen a anunciar. */
  honeypotLabel: string;
  messages: {
    success: string;
    name: string;
    contact: string;
    invalid: string;
    rateLimited: string;
    error: string;
  };
}

const es: CoachLeadFormCopy = {
  id: 'quiero-corvo',
  eyebrow: 'Quiero Corvo para mis clientes',
  title: 'Dejanos tus datos y te escribimos',
  body: 'Contanos cómo contactarte y cuántos clientes tenés. Te escribimos por el canal que elijas, te mostramos el panel y armamos juntos la puesta en marcha.',
  labels: {
    name: 'Nombre',
    instagram: 'Instagram',
    whatsapp: 'WhatsApp',
    email: 'Email',
    clientsEstimate: '¿Cuántos clientes tenés?',
    city: 'Ciudad',
    message: 'Mensaje',
  },
  placeholders: {
    name: 'Tu nombre',
    instagram: '@tucuenta',
    whatsapp: '+54 9 11 5555 5555',
    email: 'vos@ejemplo.com',
    clientsEstimate: '15',
    city: 'Buenos Aires',
    message: 'Cómo trabajás hoy, qué te gustaría resolver…',
  },
  contactHint: 'Completá al menos uno: Instagram, WhatsApp o email.',
  optional: 'opcional',
  submit: 'Quiero que me contacten',
  sending: 'Enviando…',
  honeypotLabel: 'No completes este campo',
  messages: {
    success: '¡Listo! Recibimos tus datos. Te escribimos pronto por el canal que nos dejaste.',
    name: 'Falta tu nombre.',
    contact: 'Dejanos al menos un contacto: Instagram, WhatsApp o email.',
    invalid: 'Revisá los datos: algún contacto no parece válido.',
    rateLimited: 'Recibimos varios envíos seguidos. Probá de nuevo en unos minutos.',
    error: 'No pudimos enviar el formulario. Probá de nuevo o escribinos por Instagram.',
  },
};

const en: CoachLeadFormCopy = {
  id: 'get-corvo',
  eyebrow: 'I want Corvo for my clients',
  title: 'Leave your details and we will reach out',
  body: 'Tell us how to reach you and how many clients you train. We reach out on the channel you pick, walk you through the dashboard and plan the rollout together.',
  labels: {
    name: 'Name',
    instagram: 'Instagram',
    whatsapp: 'WhatsApp',
    email: 'Email',
    clientsEstimate: 'How many clients do you train?',
    city: 'City',
    message: 'Message',
  },
  placeholders: {
    name: 'Your name',
    instagram: '@yourhandle',
    whatsapp: '+1 555 555 5555',
    email: 'you@example.com',
    clientsEstimate: '15',
    city: 'Austin',
    message: 'How you work today, what you would like to solve…',
  },
  contactHint: 'Fill in at least one: Instagram, WhatsApp or email.',
  optional: 'optional',
  submit: 'Get in touch with me',
  sending: 'Sending…',
  honeypotLabel: 'Leave this field empty',
  messages: {
    success: 'Done! We got your details. We will reach out soon on the channel you left us.',
    name: 'Your name is missing.',
    contact: 'Leave us at least one contact: Instagram, WhatsApp or email.',
    invalid: 'Check your details: one of the contacts does not look valid.',
    rateLimited: 'We received several submissions in a row. Try again in a few minutes.',
    error: 'We could not send the form. Try again or message us on Instagram.',
  },
};

export function getCoachLeadFormCopy(lang: Lang): CoachLeadFormCopy {
  return lang === 'en' ? en : es;
}
