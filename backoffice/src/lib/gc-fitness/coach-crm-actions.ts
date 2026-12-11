"use server";

// coach-crm-actions.ts — el CRM de coaches del admin de Corvo (golden-crow-website#584).
//
// Sólo admin (`getCurrentAdmin()` en cada export), Admin SDK, nada del SDK Fastify.
// Sólo se exportan funciones `async` (#785). Toda la forma pura — enums, zod,
// normalizadores, selección en memoria, CSV, plantillas — vive en
// `coach-crm-model.ts`, `coach-crm-csv.ts` y `coach-crm-templates.ts`.
//
// ## Lecturas por vista (costo Firestore)
//
// La lista trae UNA query: `orderBy(updatedAt desc).limit(500)` y filtra/ordena
// en memoria (`selectCoachCrmLeads`). `status in [...]` + `orderBy` + `owner ==`
// exigiría un índice compuesto por combinación de filtros, y el CRM son cientos
// de leads. Si algún día pasa de 500, `truncated: true` lo dice en pantalla.
//
// ## Convención de errores
//
// Precedente admin (`admin-actions.ts`): las acciones LANZAN y los wrappers de
// `app/gc-fitness/admin/crm/actions.ts` convierten a `ActionResult`. Las tres que
// llama un componente cliente directo (importar: preview + commit; exportar)
// DEVUELVEN `ActionResult`, porque un throw llega al browser como «Minified React
// error #441» (#1104).
//
// ## Rastro
//
// Cada mutación deja (a) una `activities/{id}` en el lead — la línea de tiempo que
// ve el admin — y (b) un `admin_operations` (`kind: crm_*`) que ya lee Monitoreo.

import { randomUUID } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";

import { gcFitnessAuth, gcFitnessFirestore } from "@/lib/firebase/gc-fitness-admin";

import { toActionFailure, type ActionResult } from "./action-result";
import { addCoachEmailToAllowlist } from "./admin-actions";
import { getCurrentAdmin, type CurrentAdmin } from "./auth-helpers";
import { buildCoachCrmCsv, parseCoachCrmCsv, type CoachCrmCsvRow } from "./coach-crm-csv";
import {
  COACH_CRM_LIST_WINDOW,
  COACH_CRM_PAGE_SIZE,
  canTransitionStatus,
  civilDateToFollowUpInstant,
  coachCrmLeadInputSchema,
  coachCrmLogContactSchema,
  coachCrmNoteSchema,
  coachCrmSetFollowUpSchema,
  coachCrmSetStatusSchema,
  countByStatus,
  decodeCoachCrmActivity,
  decodeCoachCrmLead,
  dedupeKeys,
  dueFollowUps,
  estimatedMonthlyUsd,
  selectCoachCrmLeads,
  type CoachCrmActivity,
  type CoachCrmActivityType,
  type CoachCrmChannel,
  type CoachCrmLead,
  type CoachCrmLeadInput,
  type CoachCrmListFilters,
  type CoachCrmStatus,
  type CoachCrmStatusCounts,
} from "./coach-crm-model";
import { FirestoreCollections } from "./collections";
import { civilDateToday } from "./civil-date";

const LEADS = FirestoreCollections.coachCrmLeads;
const ACTIVITIES = FirestoreCollections.coachCrmActivities;
const IMPORT_MAX_ROWS = 2000;
const BATCH_MAX_OPS = 400;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers (no exportados: un "use server" sólo exporta async)
// ─────────────────────────────────────────────────────────────────────────────

function leadRef(db: FirebaseFirestore.Firestore, id: string) {
  return db.collection(LEADS).doc(id);
}

async function loadLeadOrThrow(db: FirebaseFirestore.Firestore, id: string): Promise<CoachCrmLead> {
  const snap = await leadRef(db, id).get();
  const data = snap.data();
  if (!snap.exists || !data) throw new Error("Lead not found.");
  return decodeCoachCrmLead(snap.id, data as Record<string, unknown>);
}

async function loadWindow(db: FirebaseFirestore.Firestore): Promise<CoachCrmLead[]> {
  const snap = await db.collection(LEADS).orderBy("updatedAt", "desc").limit(COACH_CRM_LIST_WINDOW).get();
  return snap.docs.map((d) => decodeCoachCrmLead(d.id, (d.data() ?? {}) as Record<string, unknown>));
}

interface ActivityInput {
  type: CoachCrmActivityType;
  channel?: CoachCrmChannel | null;
  fromStatus?: CoachCrmStatus | null;
  toStatus?: CoachCrmStatus | null;
  note?: string | null;
}

function activityDoc(admin: CurrentAdmin, input: ActivityInput): Record<string, unknown> {
  return {
    type: input.type,
    channel: input.channel ?? null,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    note: input.note && input.note.trim().length > 0 ? input.note.trim() : null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
    createdByEmail: admin.email,
  };
}

async function addActivity(db: FirebaseFirestore.Firestore, admin: CurrentAdmin, leadId: string, input: ActivityInput) {
  await leadRef(db, leadId).collection(ACTIVITIES).doc(randomUUID()).set(activityDoc(admin, input));
}

async function writeCrmOperation(
  db: FirebaseFirestore.Firestore,
  admin: CurrentAdmin,
  kind: string,
  targetId: string,
  summary: Record<string, unknown>,
) {
  await db.collection(FirestoreCollections.adminOperations).add({
    actorUid: admin.uid,
    kind,
    mode: "execute",
    targetUid: targetId,
    status: "success",
    summary,
    errorMessage: null,
    createdAt: FieldValue.serverTimestamp(),
  });
}

/** Los campos editables → doc (sin los sellos). `estimatedMonthlyUsd` se deriva acá, siempre. */
function leadFields(input: CoachCrmLeadInput, fallbackOwner: string): Record<string, unknown> {
  return {
    name: input.name,
    brand: input.brand,
    city: input.city,
    country: input.country,
    instagram: input.instagram,
    whatsapp: input.whatsapp,
    email: input.email,
    website: input.website,
    clientsEstimate: input.clientsEstimate,
    estimatedMonthlyUsd: estimatedMonthlyUsd(input.clientsEstimate),
    source: input.source,
    owner: input.owner ?? fallbackOwner,
    notes: input.notes,
    nextFollowUpAt: input.nextFollowUpOn ? civilDateToFollowUpInstant(input.nextFollowUpOn) : null,
  };
}

/** Un lead existente que comparta instagram / email / whatsapp con `keys` (distinto de `excludeId`). */
async function findDuplicate(
  db: FirebaseFirestore.Firestore,
  keys: { instagram: string | null; email: string | null; whatsapp: string | null },
  excludeId: string | null,
): Promise<{ id: string; field: "instagram" | "email" | "whatsapp" } | null> {
  const checks: Array<["instagram" | "email" | "whatsapp", string | null]> = [
    ["instagram", keys.instagram],
    ["email", keys.email],
    ["whatsapp", keys.whatsapp],
  ];
  for (const [field, value] of checks) {
    if (!value) continue;
    const snap = await db.collection(LEADS).where(field, "==", value).limit(2).get();
    const hit = snap.docs.find((d) => d.id !== excludeId);
    if (hit) return { id: hit.id, field };
  }
  return null;
}

function duplicateMessage(dup: { field: string }): string {
  return `Ya existe un lead con ese ${dup.field === "instagram" ? "Instagram" : dup.field === "email" ? "email" : "WhatsApp"}.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Lectura
// ─────────────────────────────────────────────────────────────────────────────

export interface CoachCrmListResult {
  /** Filtrados y ordenados, hasta `COACH_CRM_PAGE_SIZE`. */
  leads: CoachCrmLead[];
  /** Cuántos pasan el filtro (puede ser > `leads.length`). */
  total: number;
  /** Embudo SIN filtrar. */
  counts: CoachCrmStatusCounts;
  owners: string[];
  cities: string[];
  /** Hay más de `COACH_CRM_LIST_WINDOW` leads: la ventana no los vio todos. */
  truncated: boolean;
  todayCivil: string;
}

export async function listCoachCrmLeads(filters: CoachCrmListFilters, timeZone: string): Promise<CoachCrmListResult> {
  await getCurrentAdmin();
  const db = gcFitnessFirestore();
  const all = await loadWindow(db);
  const todayCivil = civilDateToday(timeZone);
  const selected = selectCoachCrmLeads(all, filters, todayCivil, timeZone);
  const owners = Array.from(new Set(all.map((l) => l.owner).filter(Boolean))).sort();
  const cities = Array.from(new Set(all.map((l) => l.city).filter((c): c is string => !!c))).sort((a, b) =>
    a.localeCompare(b),
  );
  return {
    leads: selected.slice(0, COACH_CRM_PAGE_SIZE),
    total: selected.length,
    counts: countByStatus(all),
    owners,
    cities,
    truncated: all.length >= COACH_CRM_LIST_WINDOW,
    todayCivil,
  };
}

export interface CoachCrmDueToday {
  count: number;
  top: CoachCrmLead[];
}

/** El bloque «Seguimientos de hoy» del home del admin: vencidos + de hoy, los 5 más atrasados. */
export async function loadCoachCrmDueToday(timeZone: string): Promise<CoachCrmDueToday> {
  await getCurrentAdmin();
  const db = gcFitnessFirestore();
  const all = await loadWindow(db);
  const due = dueFollowUps(all, civilDateToday(timeZone), timeZone);
  return { count: due.length, top: due.slice(0, 5) };
}

export interface CoachCrmLeadDetail {
  lead: CoachCrmLead;
  activities: CoachCrmActivity[];
}

export async function getCoachCrmLead(id: string): Promise<CoachCrmLeadDetail | null> {
  await getCurrentAdmin();
  const db = gcFitnessFirestore();
  const snap = await leadRef(db, id).get();
  const data = snap.data();
  if (!snap.exists || !data) return null;
  const actsSnap = await leadRef(db, id).collection(ACTIVITIES).orderBy("createdAt", "desc").limit(200).get();
  return {
    lead: decodeCoachCrmLead(snap.id, data as Record<string, unknown>),
    activities: actsSnap.docs.map((d) => decodeCoachCrmActivity(d.id, (d.data() ?? {}) as Record<string, unknown>)),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mutaciones (lanzan; los wrappers de la página devuelven ActionResult)
// ─────────────────────────────────────────────────────────────────────────────

export async function createCoachCrmLead(input: unknown): Promise<{ ok: true; id: string }> {
  const admin = await getCurrentAdmin();
  const parsed = coachCrmLeadInputSchema.parse(input);
  const db = gcFitnessFirestore();
  const dup = await findDuplicate(db, parsed, null);
  if (dup) throw new Error(duplicateMessage(dup));
  const id = randomUUID();
  await leadRef(db, id).set({
    ...leadFields(parsed, admin.email),
    status: "nuevo",
    lastContactAt: null,
    coachUid: null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
  });
  await addActivity(db, admin, id, { type: "created", toStatus: "nuevo" });
  await writeCrmOperation(db, admin, "crm_lead_create", id, { name: parsed.name, source: parsed.source });
  return { ok: true, id };
}

export async function updateCoachCrmLead(id: string, input: unknown): Promise<{ ok: true }> {
  const admin = await getCurrentAdmin();
  const parsed = coachCrmLeadInputSchema.parse(input);
  const db = gcFitnessFirestore();
  const before = await loadLeadOrThrow(db, id);
  const dup = await findDuplicate(db, parsed, id);
  if (dup) throw new Error(duplicateMessage(dup));
  await leadRef(db, id).update({
    ...leadFields(parsed, before.owner || admin.email),
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
  });
  const changed = (["name", "brand", "city", "country", "instagram", "whatsapp", "email", "website", "clientsEstimate", "source", "owner", "notes"] as const).filter(
    (k) => (before[k] ?? null) !== (parsed[k] ?? null),
  );
  await addActivity(db, admin, id, { type: "updated", note: changed.length > 0 ? changed.join(", ") : null });
  return { ok: true };
}

export async function setCoachCrmLeadStatus(input: unknown): Promise<{ ok: true; status: CoachCrmStatus }> {
  const admin = await getCurrentAdmin();
  const parsed = coachCrmSetStatusSchema.parse(input);
  const db = gcFitnessFirestore();
  const lead = await loadLeadOrThrow(db, parsed.id);
  if (parsed.status === "activo") throw new Error("A «activo» se llega con «Convertir en coach».");
  if (!canTransitionStatus(lead.status, parsed.status)) throw new Error("El lead ya está en ese estado.");
  await leadRef(db, parsed.id).update({
    status: parsed.status,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
  });
  await addActivity(db, admin, parsed.id, {
    type: "status",
    fromStatus: lead.status,
    toStatus: parsed.status,
    note: parsed.note ?? null,
  });
  await writeCrmOperation(db, admin, "crm_lead_status", parsed.id, { from: lead.status, to: parsed.status });
  return { ok: true, status: parsed.status };
}

export async function addCoachCrmNote(input: unknown): Promise<{ ok: true }> {
  const admin = await getCurrentAdmin();
  const parsed = coachCrmNoteSchema.parse(input);
  const db = gcFitnessFirestore();
  await loadLeadOrThrow(db, parsed.id);
  await addActivity(db, admin, parsed.id, { type: "note", note: parsed.note });
  await leadRef(db, parsed.id).update({ updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid });
  return { ok: true };
}

/** Sella `lastContactAt`, deja la actividad `contact` y, si estaba en `nuevo`, pasa a `contactado`. */
export async function logCoachCrmContact(input: unknown): Promise<{ ok: true; status: CoachCrmStatus }> {
  const admin = await getCurrentAdmin();
  const parsed = coachCrmLogContactSchema.parse(input);
  const db = gcFitnessFirestore();
  const lead = await loadLeadOrThrow(db, parsed.id);
  const nextStatus: CoachCrmStatus = parsed.advanceFromNuevo && lead.status === "nuevo" ? "contactado" : lead.status;
  await leadRef(db, parsed.id).update({
    lastContactAt: FieldValue.serverTimestamp(),
    status: nextStatus,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
  });
  await addActivity(db, admin, parsed.id, {
    type: "contact",
    channel: parsed.channel,
    fromStatus: nextStatus !== lead.status ? lead.status : null,
    toStatus: nextStatus !== lead.status ? nextStatus : null,
    note: parsed.note ?? null,
  });
  return { ok: true, status: nextStatus };
}

export async function setCoachCrmFollowUp(input: unknown): Promise<{ ok: true }> {
  const admin = await getCurrentAdmin();
  const parsed = coachCrmSetFollowUpSchema.parse(input);
  const db = gcFitnessFirestore();
  await loadLeadOrThrow(db, parsed.id);
  await leadRef(db, parsed.id).update({
    nextFollowUpAt: parsed.nextFollowUpOn ? civilDateToFollowUpInstant(parsed.nextFollowUpOn) : null,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
  });
  return { ok: true };
}

export interface CoachCrmConversionResult {
  ok: true;
  email: string;
  coachUid: string | null;
}

/**
 * «Convertir en coach»: agrega el email a `coach_allowlist` (la misma acción del
 * home del admin), pasa el lead a `activo`, guarda `coachUid` si ya existe un
 * usuario con ese email (si no, queda null hasta que inicie sesión) y deja la
 * actividad `converted`.
 */
export async function convertCoachCrmLeadToCoach(input: unknown): Promise<CoachCrmConversionResult> {
  const admin = await getCurrentAdmin();
  const { id } = coachCrmNoteSchema.pick({ id: true }).parse(input);
  const db = gcFitnessFirestore();
  const lead = await loadLeadOrThrow(db, id);
  if (!lead.email) throw new Error("El lead necesita un email para convertirse en coach.");
  if (lead.status === "activo") throw new Error("Este lead ya es coach.");
  const { email } = await addCoachEmailToAllowlist(lead.email);
  let coachUid: string | null = null;
  try {
    const user = await gcFitnessAuth().getUserByEmail(email);
    coachUid = user.uid;
  } catch {
    coachUid = null;
  }
  await leadRef(db, id).update({
    status: "activo",
    coachUid,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
  });
  await addActivity(db, admin, id, {
    type: "converted",
    fromStatus: lead.status,
    toStatus: "activo",
    note: coachUid ? `uid ${coachUid}` : null,
  });
  await writeCrmOperation(db, admin, "crm_lead_convert", id, { email, coachUid, from: lead.status });
  return { ok: true, email, coachUid };
}

// ─────────────────────────────────────────────────────────────────────────────
// CSV (los llama un componente cliente → devuelven ActionResult)
// ─────────────────────────────────────────────────────────────────────────────

export type CoachCrmImportRowAction = "create" | "duplicate" | "invalid";

export interface CoachCrmImportPreviewRow {
  line: number;
  name: string;
  instagram: string | null;
  email: string | null;
  whatsapp: string | null;
  action: CoachCrmImportRowAction;
  /** Para `duplicate`: el lead existente (o la línea anterior del mismo archivo). */
  matchId: string | null;
  error: string | null;
}

export interface CoachCrmImportPreview {
  rows: CoachCrmImportPreviewRow[];
  toCreate: number;
  duplicates: number;
  invalid: number;
  unknownHeaders: string[];
  errors: string[];
}

interface PlannedRow {
  row: CoachCrmCsvRow;
  parsed: CoachCrmLeadInput | null;
  status: CoachCrmStatus | null;
  action: CoachCrmImportRowAction;
  matchId: string | null;
  error: string | null;
}

/** El plan de importación: qué fila crea, cuál duplica a qué lead, cuál es inválida. Compartido por preview y commit. */
async function planImport(db: FirebaseFirestore.Firestore, csvText: string): Promise<{ plan: PlannedRow[]; unknownHeaders: string[]; errors: string[] }> {
  const parsed = parseCoachCrmCsv(csvText);
  const errors = [...parsed.errors];
  if (parsed.rows.length > IMPORT_MAX_ROWS) {
    errors.push(`Máximo ${IMPORT_MAX_ROWS} filas por importación (el archivo tiene ${parsed.rows.length}).`);
    return { plan: [], unknownHeaders: parsed.unknownHeaders, errors };
  }
  // Claves de TODOS los leads existentes (3 campos proyectados), para deduplicar.
  const existingSnap = await db.collection(LEADS).select("instagram", "email", "whatsapp").get();
  const keyToId = new Map<string, string>();
  for (const d of existingSnap.docs) {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    for (const key of dedupeKeys({
      instagram: typeof data.instagram === "string" ? data.instagram : null,
      email: typeof data.email === "string" ? data.email : null,
      whatsapp: typeof data.whatsapp === "string" ? data.whatsapp : null,
    })) {
      keyToId.set(key, d.id);
    }
  }
  const plan: PlannedRow[] = [];
  for (const row of parsed.rows) {
    const result = coachCrmLeadInputSchema.safeParse({
      name: row.name,
      brand: row.brand,
      city: row.city,
      country: row.country,
      instagram: row.instagram,
      whatsapp: row.whatsapp,
      email: row.email,
      website: row.website,
      clientsEstimate: row.clientsEstimate,
      source: row.source ?? "otro",
      owner: row.owner,
      notes: row.notes,
      nextFollowUpOn: row.nextFollowUpOn,
    });
    if (!result.success) {
      plan.push({ row, parsed: null, status: null, action: "invalid", matchId: null, error: toActionFailure(result.error).error });
      continue;
    }
    const keys = dedupeKeys(result.data);
    const matchId = keys.map((k) => keyToId.get(k)).find((v): v is string => typeof v === "string") ?? null;
    if (matchId) {
      plan.push({ row, parsed: result.data, status: row.status, action: "duplicate", matchId, error: null });
      continue;
    }
    const newId = randomUUID();
    for (const k of keys) keyToId.set(k, newId);
    plan.push({ row, parsed: result.data, status: row.status, action: "create", matchId: newId, error: null });
  }
  return { plan, unknownHeaders: parsed.unknownHeaders, errors };
}

export async function previewCoachCrmImport(csvText: string): Promise<ActionResult<{ preview: CoachCrmImportPreview }>> {
  try {
    await getCurrentAdmin();
    const db = gcFitnessFirestore();
    const { plan, unknownHeaders, errors } = await planImport(db, String(csvText ?? ""));
    const rows: CoachCrmImportPreviewRow[] = plan.map((p) => ({
      line: p.row.line,
      name: p.parsed?.name ?? p.row.name,
      instagram: p.parsed?.instagram ?? null,
      email: p.parsed?.email ?? null,
      whatsapp: p.parsed?.whatsapp ?? null,
      action: p.action,
      matchId: p.action === "duplicate" ? p.matchId : null,
      error: p.error,
    }));
    return {
      ok: true,
      preview: {
        rows,
        toCreate: rows.filter((r) => r.action === "create").length,
        duplicates: rows.filter((r) => r.action === "duplicate").length,
        invalid: rows.filter((r) => r.action === "invalid").length,
        unknownHeaders,
        errors,
      },
    };
  } catch (err) {
    return toActionFailure(err);
  }
}

export interface CoachCrmImportResult {
  created: number;
  updated: number;
  skipped: number;
  invalid: number;
}

/**
 * Aplica el plan: crea los nuevos y, con `duplicates: "update"`, completa los
 * campos NO vacíos del CSV sobre el lead existente (nunca pisa `status` ni
 * `owner` si el CSV no los trae; `notes` se agrega al final). Cada lead tocado
 * recibe una actividad `import`.
 */
export async function commitCoachCrmImport(input: {
  csvText: string;
  duplicates: "skip" | "update";
}): Promise<ActionResult<{ result: CoachCrmImportResult }>> {
  try {
    const admin = await getCurrentAdmin();
    const duplicates = input?.duplicates === "update" ? "update" : "skip";
    const db = gcFitnessFirestore();
    const { plan, errors } = await planImport(db, String(input?.csvText ?? ""));
    if (plan.length === 0 && errors.length > 0) throw new Error(errors[0]);

    const result: CoachCrmImportResult = { created: 0, updated: 0, skipped: 0, invalid: 0 };
    let batch = db.batch();
    let ops = 0;
    const flush = async () => {
      if (ops > 0) await batch.commit();
      batch = db.batch();
      ops = 0;
    };
    const op = async () => {
      ops += 1;
      if (ops >= BATCH_MAX_OPS) await flush();
    };
    const stamp = `import ${new Date().toISOString().slice(0, 10)}`;

    for (const p of plan) {
      if (p.action === "invalid" || !p.parsed) {
        result.invalid += 1;
        continue;
      }
      if (p.action === "duplicate") {
        if (duplicates === "skip" || !p.matchId) {
          result.skipped += 1;
          continue;
        }
        const ref = leadRef(db, p.matchId);
        const existingSnap = await ref.get();
        const existing = decodeCoachCrmLead(p.matchId, (existingSnap.data() ?? {}) as Record<string, unknown>);
        const patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid };
        const fill = (k: "brand" | "city" | "country" | "instagram" | "whatsapp" | "email" | "website") => {
          if (p.parsed && p.parsed[k] && !existing[k]) patch[k] = p.parsed[k];
        };
        (["brand", "city", "country", "instagram", "whatsapp", "email", "website"] as const).forEach(fill);
        if (p.parsed.clientsEstimate !== null && existing.clientsEstimate === null) {
          patch.clientsEstimate = p.parsed.clientsEstimate;
          patch.estimatedMonthlyUsd = estimatedMonthlyUsd(p.parsed.clientsEstimate);
        }
        if (p.row.source && p.parsed.source !== existing.source) patch.source = p.parsed.source;
        if (p.status && p.status !== "activo" && p.status !== existing.status) patch.status = p.status;
        if (p.parsed.owner && p.parsed.owner !== existing.owner) patch.owner = p.parsed.owner;
        if (p.parsed.nextFollowUpOn && !existing.nextFollowUpAtISO) {
          patch.nextFollowUpAt = civilDateToFollowUpInstant(p.parsed.nextFollowUpOn);
        }
        if (p.parsed.notes && !existing.notes.includes(p.parsed.notes)) {
          patch.notes = existing.notes ? `${existing.notes}\n${p.parsed.notes}` : p.parsed.notes;
        }
        batch.update(ref, patch);
        await op();
        batch.set(ref.collection(ACTIVITIES).doc(randomUUID()), activityDoc(admin, { type: "import", note: `${stamp} (actualizado)` }));
        await op();
        result.updated += 1;
        continue;
      }
      const id = p.matchId ?? randomUUID();
      const ref = leadRef(db, id);
      batch.set(ref, {
        ...leadFields(p.parsed, admin.email),
        status: p.status ?? "nuevo",
        lastContactAt: null,
        coachUid: null,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: admin.uid,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: admin.uid,
      });
      await op();
      batch.set(ref.collection(ACTIVITIES).doc(randomUUID()), activityDoc(admin, { type: "import", toStatus: p.status ?? "nuevo", note: stamp }));
      await op();
      result.created += 1;
    }
    await flush();
    await writeCrmOperation(db, admin, "crm_import_csv", "coach_crm_leads", { ...result, duplicates });
    return { ok: true, result };
  } catch (err) {
    return toActionFailure(err);
  }
}

export async function exportCoachCrmCsv(
  filters: CoachCrmListFilters,
  timeZone: string,
): Promise<ActionResult<{ csv: string; filename: string; count: number }>> {
  try {
    await getCurrentAdmin();
    const db = gcFitnessFirestore();
    const all = await loadWindow(db);
    const selected = selectCoachCrmLeads(all, filters, civilDateToday(timeZone), timeZone);
    return {
      ok: true,
      csv: buildCoachCrmCsv(selected),
      filename: `corvo-crm-coaches-${new Date().toISOString().slice(0, 10)}.csv`,
      count: selected.length,
    };
  } catch (err) {
    return toActionFailure(err);
  }
}
