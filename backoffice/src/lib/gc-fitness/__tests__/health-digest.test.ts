// __tests__/health-digest.test.ts
//
// The daily red-tile digest (gc-fitness#1765) is a pure function of the dashboard data:
// `null` when there is nothing red and every source answered (no mail), otherwise a mail
// in the Spanish catalog's own words. Fixtures are the shapes load-health.ts produces.

import { buildHealthDigest, DIGEST_WINDOW, fill, parseRecipients } from "@/lib/gc-fitness/health/digest";
import type { EndpointHealth, FlowHealth, HealthDashboardData } from "@/lib/gc-fitness/health/types";

const T0 = Date.parse("2026-12-10T12:00:00Z");

function tile(partial: Partial<FlowHealth> & Pick<FlowHealth, "key">): FlowHealth {
  return { values: {}, value: { kind: "none" }, status: "ok", reasons: [], source: "firestore", ...partial };
}

function endpoint(partial: Partial<EndpointHealth> & Pick<EndpointHealth, "service">): EndpointHealth {
  return {
    background: false,
    total: 0,
    ok2xx: 0,
    client4xx: 0,
    server5xx: 0,
    errorRate: 0,
    clientErrorRate: 0,
    p50Ms: null,
    p95Ms: null,
    status: "ok",
    reasons: [],
    requests: [],
    errors: [],
    ...partial,
  };
}

function data(partial: Partial<HealthDashboardData> = {}): HealthDashboardData {
  return {
    window: "24h",
    generatedAt: T0 + 5_000,
    rangeStart: T0 - 86_400_000,
    rangeEnd: T0,
    endpoints: [],
    flows: [],
    productFlows: [],
    degraded: [],
    ...partial,
  };
}

describe("buildHealthDigest", () => {
  it("is null when nothing is red and every source answered — amber and grey are the page's business", () => {
    const d = data({
      endpoints: [endpoint({ service: "coachaddclient", total: 50, status: "warn", reasons: [{ key: "p95", values: { ms: 2_500, limitMs: 2_000 } }] })],
      flows: [tile({ key: "invites", status: "warn" }), tile({ key: "error-logs", status: "unknown" })],
      productFlows: [tile({ key: "habits", status: "ok" })],
    });
    expect(buildHealthDigest(d)).toBeNull();
    expect(DIGEST_WINDOW).toBe("24h");
  });

  it("lists every red tile with its catalog title, headline, detail and reasons, in Spanish", () => {
    const d = data({
      flows: [
        tile({
          key: "invites",
          values: { sent: 0, skipped: 7, failed: 0 },
          value: { kind: "count", n: 0 },
          status: "crit",
          reasons: [{ key: "invitesSkipped", values: { count: 7 } }],
          source: "inviteMarkers",
        }),
        tile({
          key: "fn-flow",
          values: { flow: "invite", ok: 20, skipped: 0, failed: 6, rejected: 0 },
          value: { kind: "pct", rate: 20 / 26 },
          status: "crit",
          reasons: [
            { key: "fnFlowFailedMany", values: { count: 6, total: 26, limit: 5 } },
            { key: "logSample", values: undefined, text: "invite.send failed ×5" },
          ],
          source: "cloudLogging",
        }),
        tile({ key: "signin-ios", status: "ok" }),
      ],
      productFlows: [
        tile({
          key: "habits",
          values: { current: 3, previous: 120 },
          value: { kind: "count", n: 3 },
          status: "crit",
          reasons: [{ key: "flowDrop", values: { count: 3, previous: 120, delta: -0.975 } }],
          delta: -0.975,
        }),
      ],
    });
    const digest = buildHealthDigest(d, { baseUrl: "https://backoffice.example/" });
    expect(digest).not.toBeNull();
    expect(digest!.redCount).toBe(3);
    expect(digest!.subject).toBe("[Corvo] Salud de la plataforma: 3 en rojo (Últimas 24 h)");

    const { text, html } = digest!;
    expect(text).toContain("Salud de la plataforma — Últimas 24 h");
    expect(text).toContain("Tiles en rojo (3):");
    expect(text).toContain("- Mail de invitación: 0 — 0 enviados · 7 skipped · 0 failed");
    expect(text).toContain("    · 7 «skipped»: el servidor no tiene SMTP (#1762)");
    // The fn-flow title takes `{flow}`; the pct headline follows the es locale.
    expect(text).toMatch(/- Functions · invite: 76,9\s?% — 20 ok · 0 skipped · 6 failed · 0 rejected/);
    expect(text).toContain("    · 6 pasos tiraron ≥ 5 (26 intentos)");
    expect(text).toContain("    · invite.send failed ×5");
    // Product-flow detail interpolates the delta.
    expect(text).toMatch(/- Hábitos marcados: 3 — ventana anterior: 120 \(-98\s?%\)/);
    expect(text).not.toContain("Sign-in con proveedor");
    expect(text).not.toContain("Endpoints en rojo");
    expect(text).toContain("Tablero: https://backoffice.example/gc-fitness/admin/health?window=24h");
    expect(html).toContain('<a href="https://backoffice.example/gc-fitness/admin/health?window=24h">');
    expect(html).toContain("Mail de invitación: 0 — 0 enviados · 7 skipped · 0 failed");
  });

  it("a red «Relojes» tile (gc-fitness#1877) lists with its platform, codes and last failure", () => {
    const digest = buildHealthDigest(
      data({
        flows: [
          tile({
            key: "watch-android",
            values: { failures: 5, users: 3, ok: 12, previous: 0, top: "watch.finish/client_mismatch ×5" },
            value: { kind: "count", n: 5 },
            status: "crit",
            reasons: [
              { key: "watchFailuresCrit", values: { count: 5, users: 3, limit: 3 } },
              { key: "logSample", values: undefined, text: "watch.finish/client_mismatch ×5" },
              { key: "watchLastFailure", values: { agoMs: 2 * 3_600_000 } },
            ],
          }),
          tile({ key: "watch-ios", status: "ok", values: { failures: 0, users: 0, ok: 37, previous: 0, top: "—" } }),
        ],
      }),
    );
    expect(digest!.redCount).toBe(1);
    expect(digest!.text).toContain(
      "- Relojes · Wear OS: 5 — 5 fallos · 3 usuarios afectados · 12 finishes OK · ventana anterior: 0 fallos · watch.finish/client_mismatch ×5",
    );
    expect(digest!.text).toContain("    · 5 fallos del reloj de 3 usuarios ≥ 3: un release roto o un camino muerto");
    expect(digest!.text).toContain("    · último fallo hace 2 h");
    expect(digest!.text).not.toContain("Apple Watch");
  });

  it("lists red endpoints and degraded sources; a degraded source alone is enough to send", () => {
    const degradedOnly = buildHealthDigest(data({ degraded: [{ source: "Cloud Logging", message: "logging 403: permission denied" }] }));
    expect(degradedOnly!.subject).toBe("[Corvo] Salud de la plataforma: 1 fuente degradada (Últimas 24 h)");
    expect(degradedOnly!.redCount).toBe(0);
    expect(degradedOnly!.text).toContain("Fuentes que no respondieron (1):\n- Cloud Logging: logging 403: permission denied");
    expect(degradedOnly!.text).not.toContain("Tablero:");

    const both = buildHealthDigest(
      data({
        endpoints: [
          endpoint({
            service: "provisionguest",
            total: 40,
            server5xx: 4,
            p95Ms: 6_200,
            status: "crit",
            reasons: [
              { key: "serverErrorRate", values: { pct: 0.1, limitPct: 0.05 } },
              { key: "p95", values: { ms: 6_200, limitMs: 5_000 } },
            ],
          }),
        ],
        degraded: [
          { source: "Cloud Run (Monitoring)", message: "quota" },
          { source: "Cloud Logging", message: "403" },
        ],
      }),
    );
    expect(both!.subject).toBe("[Corvo] Salud de la plataforma: 1 en rojo · 2 fuentes degradadas (Últimas 24 h)");
    expect(both!.text).toContain("Endpoints en rojo (1):\n- provisionguest: 40 pedidos · 4 × 5xx · p95 6200 ms");
    expect(both!.text).toMatch(/· 5xx 10,0\s?% ≥ 5,0\s?%/);
    expect(both!.text).toContain("· p95 6,2 s ≥ 5,0 s");
    // HTML escapes operator text.
    const escaped = buildHealthDigest(data({ degraded: [{ source: "x", message: "<script>alert(1)</script>" }] }));
    expect(escaped!.html).not.toContain("<script>");
    expect(escaped!.html).toContain("&lt;script&gt;");
  });
});

describe("helpers", () => {
  it("fill substitutes known placeholders and leaves unknown ones visible", () => {
    expect(fill("{a} y {b} ({c})", { a: 1, b: "dos" })).toBe("1 y dos ({c})");
  });

  it("parseRecipients splits on commas, trims and drops blanks", () => {
    expect(parseRecipients(" a@x.com, b@y.com ,, ")).toEqual(["a@x.com", "b@y.com"]);
    expect(parseRecipients(undefined)).toEqual([]);
    expect(parseRecipients("")).toEqual([]);
  });
});
