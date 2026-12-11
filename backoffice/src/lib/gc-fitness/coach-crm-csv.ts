// coach-crm-csv.ts — importar y exportar leads del CRM de coaches como CSV (#584).
//
// Puro. El parser es RFC 4180 (comillas, comas y saltos dentro de comillas, BOM,
// `;` como separador alternativo cuando el encabezado no tiene comas — Excel en
// español). Los encabezados se reconocen por alias en es/en; las columnas que no
// se reconocen se ignoran. La exportación usa `csvCell` (el mismo escape
// anti-fórmula de pagos) y sale con BOM para que Excel lea los acentos.

import {
  COACH_CRM_SOURCES,
  COACH_CRM_STATUSES,
  isCoachCrmSource,
  isCoachCrmStatus,
  type CoachCrmLead,
  type CoachCrmSource,
  type CoachCrmStatus,
} from "./coach-crm-model";
import { csvCell } from "./payments-model";

/** Columnas documentadas (en este orden sale la exportación y la plantilla). */
export const COACH_CRM_CSV_COLUMNS = [
  "name",
  "brand",
  "city",
  "country",
  "instagram",
  "whatsapp",
  "email",
  "website",
  "clients_estimate",
  "source",
  "status",
  "owner",
  "next_follow_up",
  "last_contact",
  "notes",
] as const;
export type CoachCrmCsvColumn = (typeof COACH_CRM_CSV_COLUMNS)[number];

/** Lo que trae una fila ya mapeada (strings crudos; la validación la hace el zod del modelo). */
export interface CoachCrmCsvRow {
  line: number;
  name: string;
  brand: string;
  city: string;
  country: string;
  instagram: string;
  whatsapp: string;
  email: string;
  website: string;
  clientsEstimate: string;
  source: CoachCrmSource | null;
  status: CoachCrmStatus | null;
  owner: string;
  nextFollowUpOn: string;
  notes: string;
}

const HEADER_ALIASES: Record<CoachCrmCsvColumn, string[]> = {
  name: ["name", "nombre", "coach", "contact", "contacto", "persona"],
  brand: ["brand", "marca", "gym", "gimnasio", "business", "negocio", "studio", "estudio"],
  city: ["city", "ciudad", "localidad"],
  country: ["country", "pais"],
  instagram: ["instagram", "ig", "insta", "instagram_handle", "handle"],
  whatsapp: ["whatsapp", "wa", "phone", "telefono", "celular", "tel", "mobile", "movil"],
  email: ["email", "mail", "correo", "e_mail"],
  website: ["website", "web", "url", "site", "sitio", "sitio_web", "link"],
  clients_estimate: ["clients_estimate", "clients", "clientes", "alumnos", "clientes_estimados", "estimated_clients", "n_clientes"],
  source: ["source", "fuente", "origen", "canal"],
  status: ["status", "estado"],
  owner: ["owner", "responsable", "dueno", "asignado", "assigned", "assignee"],
  next_follow_up: ["next_follow_up", "next_follow_up_at", "follow_up", "seguimiento", "proximo_seguimiento", "proximo_contacto", "next_contact"],
  last_contact: ["last_contact", "last_contact_at", "ultimo_contacto"],
  notes: ["notes", "note", "notas", "observaciones", "comentarios", "comments"],
};

const SOURCE_ALIASES: Record<string, CoachCrmSource> = {
  instagram: "instagram",
  ig: "instagram",
  insta: "instagram",
  referido: "referido",
  referral: "referido",
  referred: "referido",
  recomendado: "referido",
  formulario: "formulario",
  form: "formulario",
  web: "formulario",
  landing: "formulario",
  evento: "evento",
  event: "evento",
  otro: "otro",
  other: "otro",
};

const STATUS_ALIASES: Record<string, CoachCrmStatus> = {
  nuevo: "nuevo",
  new: "nuevo",
  contactado: "contactado",
  contacted: "contactado",
  respondio: "respondio",
  replied: "respondio",
  responded: "respondio",
  demo: "demo",
  prueba: "prueba",
  trial: "prueba",
  activo: "activo",
  active: "activo",
  sin_respuesta: "sin_respuesta",
  no_reply: "sin_respuesta",
  no_response: "sin_respuesta",
  no_interesado: "no_interesado",
  not_interested: "no_interesado",
  no_encaja: "no_encaja",
  no_fit: "no_encaja",
  not_a_fit: "no_encaja",
};

export function normalizeHeaderKey(value: string): string {
  return value
    .replace(/^﻿/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function parseCoachCrmSource(value: string): CoachCrmSource | null {
  const key = normalizeHeaderKey(value);
  if (!key) return null;
  if (isCoachCrmSource(key)) return key;
  return SOURCE_ALIASES[key] ?? null;
}

export function parseCoachCrmStatus(value: string): CoachCrmStatus | null {
  const key = normalizeHeaderKey(value);
  if (!key) return null;
  if (isCoachCrmStatus(key)) return key;
  return STATUS_ALIASES[key] ?? null;
}

/** `12/03/2026`, `2026-03-12`, `12-03-2026` → `2026-03-12`; cualquier otra cosa → "". */
export function parseCsvCivilDate(value: string): string {
  const s = value.trim();
  if (!s) return "";
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return "";
}

/** RFC 4180 → filas de celdas (sin recortar). Una fila vacía queda como `[""]` para no correr los números de línea. */
export function parseCsvRecords(text: string, delimiter: "," | ";" = ","): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    const next = src[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i += 1;
      row.push(cell);
      records.push(row); // las filas vacías quedan: así `line` es la línea REAL del archivo
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }
  return records;
}

/** Elige `;` cuando la primera línea tiene más `;` que `,` (Excel en español). */
export function detectDelimiter(text: string): "," | ";" {
  const firstLine = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  const commas = (firstLine.match(/,/g) ?? []).length;
  const semis = (firstLine.match(/;/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

export interface CoachCrmCsvParseResult {
  rows: CoachCrmCsvRow[];
  /** Columnas del encabezado que no se reconocieron (se ignoran). */
  unknownHeaders: string[];
  /** Columnas reconocidas, en orden de aparición. */
  recognized: CoachCrmCsvColumn[];
  /** Errores de forma (sin encabezado `name`, fila sin nombre…). */
  errors: string[];
}

export function parseCoachCrmCsv(text: string): CoachCrmCsvParseResult {
  const records = parseCsvRecords(text, detectDelimiter(text));
  if (records.length === 0) return { rows: [], unknownHeaders: [], recognized: [], errors: ["El CSV está vacío."] };
  const header = records[0];
  const mapping: Array<CoachCrmCsvColumn | null> = header.map((h) => {
    const key = normalizeHeaderKey(h);
    for (const column of COACH_CRM_CSV_COLUMNS) {
      if (column === key || HEADER_ALIASES[column].includes(key)) return column;
    }
    return null;
  });
  const recognized = mapping.filter((c): c is CoachCrmCsvColumn => c !== null);
  const unknownHeaders = header.filter((_, i) => mapping[i] === null).map((h) => h.trim()).filter(Boolean);
  const errors: string[] = [];
  if (!recognized.includes("name")) {
    errors.push("Falta la columna `name` (nombre).");
    return { rows: [], unknownHeaders, recognized, errors };
  }
  const rows: CoachCrmCsvRow[] = [];
  for (let r = 1; r < records.length; r += 1) {
    const cells = records[r];
    if (cells.every((c) => c.trim().length === 0)) continue; // línea en blanco
    const get = (column: CoachCrmCsvColumn): string => {
      const idx = mapping.indexOf(column);
      return idx >= 0 ? (cells[idx] ?? "").trim() : "";
    };
    const name = get("name");
    if (!name) {
      errors.push(`Línea ${r + 1}: sin nombre, se omite.`);
      continue;
    }
    rows.push({
      line: r + 1,
      name,
      brand: get("brand"),
      city: get("city"),
      country: get("country"),
      instagram: get("instagram"),
      whatsapp: get("whatsapp"),
      email: get("email"),
      website: get("website"),
      clientsEstimate: get("clients_estimate"),
      source: parseCoachCrmSource(get("source")),
      status: parseCoachCrmStatus(get("status")),
      owner: get("owner"),
      nextFollowUpOn: parseCsvCivilDate(get("next_follow_up")),
      notes: get("notes"),
    });
  }
  return { rows, unknownHeaders, recognized, errors };
}

/** Plantilla vacía con las columnas documentadas (para descargar y completar). */
export function coachCrmCsvTemplate(): string {
  return `﻿${COACH_CRM_CSV_COLUMNS.join(",")}\r\nAna Pérez,Studio AP,Córdoba,Argentina,@anaperez.fit,+54 9 351 555 5555,ana@example.com,https://anaperez.fit,12,instagram,nuevo,,2026-01-15,,Entrena en el parque\r\n`;
}

/** Exportación: una fila por lead, columnas documentadas, fechas como día civil UTC-mediodía (ISO para los instantes). */
export function buildCoachCrmCsv(leads: CoachCrmLead[]): string {
  const lines = [COACH_CRM_CSV_COLUMNS.map(csvCell).join(",")];
  for (const lead of leads) {
    lines.push(
      [
        lead.name,
        lead.brand ?? "",
        lead.city ?? "",
        lead.country ?? "",
        lead.instagram ?? "",
        lead.whatsapp ?? "",
        lead.email ?? "",
        lead.website ?? "",
        lead.clientsEstimate ?? "",
        lead.source,
        lead.status,
        lead.owner,
        lead.nextFollowUpAtISO ? lead.nextFollowUpAtISO.slice(0, 10) : "",
        lead.lastContactAtISO ?? "",
        lead.notes,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** Para la documentación de la pantalla de importación. */
export const COACH_CRM_CSV_DOC = {
  columns: COACH_CRM_CSV_COLUMNS,
  sources: COACH_CRM_SOURCES,
  statuses: COACH_CRM_STATUSES,
} as const;
