// crm-labels.ts — rótulos traducidos de los enums del CRM (#584): estado, fuente,
// canal, tipo de actividad. Puro (sin "use client") para que lo llamen tanto las
// páginas server como los componentes cliente de `CrmBadges.tsx`. Cada `switch`
// usa claves literales de `crmAdmin.*`; el `t` llega por parámetro.

import type {
  CoachCrmActivityType,
  CoachCrmChannel,
  CoachCrmSource,
  CoachCrmStatus,
} from "@/lib/gc-fitness/coach-crm-model";

/** Un `t` ligado a `crmAdmin` (de `useTranslations` o `getTranslations`): sólo se usa con claves literales. */
export type CrmTranslator = (key: string, values?: Record<string, string | number | Date>) => string;

export function statusLabel(t: CrmTranslator, status: CoachCrmStatus): string {
  switch (status) {
    case "nuevo":
      return t("status.nuevo");
    case "contactado":
      return t("status.contactado");
    case "respondio":
      return t("status.respondio");
    case "demo":
      return t("status.demo");
    case "prueba":
      return t("status.prueba");
    case "activo":
      return t("status.activo");
    case "sin_respuesta":
      return t("status.sin_respuesta");
    case "no_interesado":
      return t("status.no_interesado");
    case "no_encaja":
      return t("status.no_encaja");
  }
}

export function sourceLabel(t: CrmTranslator, source: CoachCrmSource): string {
  switch (source) {
    case "instagram":
      return t("source.instagram");
    case "referido":
      return t("source.referido");
    case "formulario":
      return t("source.formulario");
    case "evento":
      return t("source.evento");
    case "otro":
      return t("source.otro");
  }
}

export function channelLabel(t: CrmTranslator, channel: CoachCrmChannel): string {
  switch (channel) {
    case "whatsapp":
      return t("channel.whatsapp");
    case "email":
      return t("channel.email");
    case "instagram":
      return t("channel.instagram");
    case "llamada":
      return t("channel.llamada");
  }
}

export function activityTypeLabel(t: CrmTranslator, type: CoachCrmActivityType): string {
  switch (type) {
    case "created":
      return t("activity.created");
    case "updated":
      return t("activity.updated");
    case "note":
      return t("activity.note");
    case "status":
      return t("activity.status");
    case "contact":
      return t("activity.contact");
    case "import":
      return t("activity.import");
    case "converted":
      return t("activity.converted");
  }
}

/** Color por estado: embudo en azul/verde, salidas apagadas. */
const STATUS_CLASS: Record<CoachCrmStatus, string> = {
  nuevo: "bg-muted text-foreground",
  contactado: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  respondio: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  demo: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  prueba: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  activo: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  sin_respuesta: "bg-muted text-muted-foreground",
  no_interesado: "bg-muted text-muted-foreground line-through",
  no_encaja: "bg-muted text-muted-foreground",
};

export function statusClass(status: CoachCrmStatus): string {
  return STATUS_CLASS[status];
}
