// Admin health dashboard (#566) — the daily red-tile digest (gc-fitness#1765).
//
// PURE: turns one `HealthDashboardData` into a mail (subject / text / html) listing every
// red tile, every red endpoint and every source that did not answer — or `null` when there
// is nothing to say, which is the common case and sends nothing. The route
// (`/api/gc-fitness/admin/health-digest`, Vercel cron) owns the env and the SMTP call.
//
// The strings are the Spanish catalog's own (`admin.health.*` in messages/es.json), filled
// with a plain `{placeholder}` substitution: the health messages use no ICU plurals, and
// going through next-intl here would drag the request-scoped loader into a cron. One
// catalog, one wording — what the operator reads in the mail is what the page shows.

import esMessages from "../../../../messages/es.json";

import { formatReasonValues, pct, signedPct } from "./thresholds";
import type { EndpointHealth, FlowHealth, FlowValue, HealthDashboardData, HealthWindow, Reason } from "./types";

export const HEALTH_PATH = "/gc-fitness/admin/health";

/** The digest always looks at the last day: the cron runs once a day. */
export const DIGEST_WINDOW: HealthWindow = "24h";

/** `GC_FITNESS_HEALTH_DIGEST_TO`: `a, b ,c` → `["a", "b", "c"]`; blanks dropped. */
export function parseRecipients(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const TZ = "America/Argentina/Buenos_Aires";
const LOCALE = "es";

export interface HealthDigest {
  subject: string;
  text: string;
  html: string;
  /** Red tiles + red endpoints, for the route's response. */
  redCount: number;
}

type Node = string | { [k: string]: Node };

function message(dotted: string): string {
  const v = dotted.split(".").reduce<Node | undefined>((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), esMessages.admin.health as Node);
  return typeof v === "string" ? v : dotted;
}

/** `{name}` → values[name]; unknown placeholders stay visible rather than vanishing. */
export function fill(template: string, values: Record<string, string | number | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (values[k] == null ? m : String(values[k])));
}

function flowValue(v: FlowValue): string {
  switch (v.kind) {
    case "pct":
      return pct(v.rate, LOCALE);
    case "ratio":
      return `${v.a.toLocaleString(LOCALE)} / ${v.b.toLocaleString(LOCALE)}`;
    case "count":
      return v.n.toLocaleString(LOCALE);
    default:
      return "—";
  }
}

function reasonText(r: Reason): string {
  return r.key === "logSample" ? (r.text ?? "") : fill(message(`reasons.${r.key}`), formatReasonValues(r.values, LOCALE));
}

function fmtTime(ts: number): string {
  return new Date(ts).toLocaleString(LOCALE, { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

interface Item {
  head: string;
  sub: string[];
}

function tileItem(f: FlowHealth): Item {
  const values = { ...f.values, delta: signedPct(f.delta, LOCALE) };
  const title = fill(message(`flows.items.${f.key}.title`), values);
  const detail = fill(message(`flows.items.${f.key}.detail`), values);
  return { head: `${title}: ${flowValue(f.value)} — ${detail}`, sub: f.reasons.map(reasonText).filter(Boolean) };
}

function endpointItem(e: EndpointHealth): Item {
  return {
    head: `${e.service}: ${e.total.toLocaleString(LOCALE)} pedidos · ${e.server5xx} × 5xx${e.p95Ms != null ? ` · p95 ${Math.round(e.p95Ms)} ms` : ""}`,
    sub: e.reasons.map(reasonText).filter(Boolean),
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

function section(title: string, items: Item[]): { text: string; html: string } | null {
  if (items.length === 0) return null;
  const text = [`${title} (${items.length}):`, ...items.flatMap((i) => [`- ${i.head}`, ...i.sub.map((s) => `    · ${s}`)])].join("\n");
  const html =
    `<h3 style="margin:16px 0 4px">${esc(title)} (${items.length})</h3><ul style="margin:0;padding-left:20px">` +
    items
      .map(
        (i) =>
          `<li>${esc(i.head)}${i.sub.length ? `<ul style="margin:2px 0 6px;padding-left:16px;color:#555">${i.sub.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}</li>`,
      )
      .join("") +
    `</ul>`;
  return { text, html };
}

/**
 * `null` when no tile or endpoint is red and every source answered. Amber is the page's
 * business: a daily mail that cries about every warm tile gets filtered within a month.
 */
export function buildHealthDigest(data: HealthDashboardData, opts: { baseUrl?: string } = {}): HealthDigest | null {
  const redTiles = [...data.flows, ...data.productFlows].filter((f) => f.status === "crit");
  const redEndpoints = data.endpoints.filter((e) => e.status === "crit");
  if (redTiles.length === 0 && redEndpoints.length === 0 && data.degraded.length === 0) return null;

  const redCount = redTiles.length + redEndpoints.length;
  const windowLabel = message(`windows.${data.window}`);
  const range = `${windowLabel} · ${fmtTime(data.rangeStart)} → ${fmtTime(data.rangeEnd)} (hora de Buenos Aires)`;
  const headline = [
    redCount > 0 ? `${redCount} en rojo` : null,
    data.degraded.length > 0 ? `${data.degraded.length} ${data.degraded.length === 1 ? "fuente degradada" : "fuentes degradadas"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const subject = `[Corvo] Salud de la plataforma: ${headline} (${windowLabel})`;

  const sections = [
    section("Tiles en rojo", redTiles.map(tileItem)),
    section("Endpoints en rojo", redEndpoints.map(endpointItem)),
    section(
      "Fuentes que no respondieron",
      data.degraded.map((d) => ({ head: `${d.source}: ${d.message}`, sub: [] })),
    ),
  ].filter((s): s is { text: string; html: string } => s !== null);

  const link = opts.baseUrl ? `${opts.baseUrl.replace(/\/$/, "")}${HEALTH_PATH}?window=${data.window}` : null;
  const title = message("title");

  const text = [
    `${title} — ${range}`,
    "",
    ...sections.map((s) => s.text + "\n"),
    link ? `Tablero: ${link}` : null,
    `Generado ${fmtTime(data.generatedAt)}. Solo se manda cuando hay algo en rojo o una fuente caída.`,
  ]
    .filter((l): l is string => l !== null)
    .join("\n");

  const html =
    `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.45;color:#111">` +
    `<h2 style="margin:0 0 4px">${esc(title)}</h2><p style="margin:0 0 8px;color:#555">${esc(range)}</p>` +
    sections.map((s) => s.html).join("") +
    (link ? `<p style="margin:16px 0 0"><a href="${esc(link)}">Abrir el tablero</a></p>` : "") +
    `<p style="margin:12px 0 0;font-size:12px;color:#777">Generado ${esc(fmtTime(data.generatedAt))}. Solo se manda cuando hay algo en rojo o una fuente caída.</p>` +
    `</div>`;

  return { subject, text, html, redCount };
}
