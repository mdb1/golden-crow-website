// __tests__/health-digest.route.test.ts — GET /api/gc-fitness/admin/health-digest (gc-fitness#1765).
//
// The Vercel cron's daily red-tile mail. Pins the guard (CRON_SECRET bearer, disabled
// without env), that nothing is loaded or sent before the guard passes, the quiet path
// (`nothing-to-report`, no mail) and the fan-out to every recipient.

const mockLoad = jest.fn();
const mockSend = jest.fn();
jest.mock("@/lib/gc-fitness/health/load-health", () => ({ loadHealthDashboard: (...a: unknown[]) => mockLoad(...a) }));
jest.mock("@/lib/gc-fitness/email/smtp", () => ({ sendMail: (...a: unknown[]) => mockSend(...a) }));

import { GET } from "@/app/api/gc-fitness/admin/health-digest/route";
import type { HealthDashboardData } from "@/lib/gc-fitness/health/types";

const ENV = { ...process.env };

function req(auth?: string): Request {
  return new Request("https://backoffice.example/api/gc-fitness/admin/health-digest", {
    headers: auth ? { authorization: auth } : {},
  });
}

const GREEN: HealthDashboardData = {
  window: "24h",
  generatedAt: 0,
  rangeStart: 0,
  rangeEnd: 86_400_000,
  endpoints: [],
  flows: [],
  productFlows: [],
  degraded: [],
};
const RED: HealthDashboardData = {
  ...GREEN,
  flows: [{ key: "invites", values: { sent: 0, skipped: 7, failed: 0 }, value: { kind: "count", n: 0 }, status: "crit", reasons: [], source: "inviteMarkers" }],
};

beforeEach(() => {
  mockLoad.mockReset();
  mockSend.mockReset();
  process.env = { ...ENV, CRON_SECRET: "s3cret", GC_FITNESS_HEALTH_DIGEST_TO: "ops@example.com, dev@example.com" };
  mockLoad.mockResolvedValue(GREEN);
  mockSend.mockResolvedValue({ ok: true });
});

afterAll(() => {
  process.env = ENV;
});

it("503 disabled without CRON_SECRET — nothing loaded, nothing sent", async () => {
  delete process.env.CRON_SECRET;
  const res = await GET(req("Bearer anything"));
  expect(res.status).toBe(503);
  await expect(res.json()).resolves.toEqual({ skipped: "disabled", missing: "CRON_SECRET" });
  expect(mockLoad).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
});

it.each([
  ["missing header", undefined],
  ["wrong secret", "Bearer nope"],
  ["right secret, wrong scheme", "s3cret"],
  ["prefix only", "Bearer s3cre"],
])("401 on %s — nothing loaded, nothing sent", async (_label, auth) => {
  const res = await GET(req(auth));
  expect(res.status).toBe(401);
  expect(mockLoad).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
});

it("503 disabled with the secret but no recipients — the guard still runs first", async () => {
  delete process.env.GC_FITNESS_HEALTH_DIGEST_TO;
  expect((await GET(req("Bearer nope"))).status).toBe(401);
  const res = await GET(req("Bearer s3cret"));
  expect(res.status).toBe(503);
  await expect(res.json()).resolves.toEqual({ skipped: "disabled", missing: "GC_FITNESS_HEALTH_DIGEST_TO" });
  expect(mockLoad).not.toHaveBeenCalled();
});

it("green board → nothing-to-report, loads the 24 h window, sends no mail", async () => {
  const res = await GET(req("Bearer s3cret"));
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toEqual({ skipped: "nothing-to-report" });
  expect(mockLoad).toHaveBeenCalledWith("24h");
  expect(mockSend).not.toHaveBeenCalled();
});

it("red board → one mail per recipient with the digest and a link back to the board on this origin", async () => {
  mockLoad.mockResolvedValue(RED);
  const res = await GET(req("Bearer s3cret"));
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toEqual({ sent: 2, failed: 0, red: 1 });
  expect(mockSend).toHaveBeenCalledTimes(2);
  expect(mockSend.mock.calls.map((c) => c[0].to)).toEqual(["ops@example.com", "dev@example.com"]);
  const mail = mockSend.mock.calls[0][0];
  expect(mail.subject).toBe("[Corvo] Salud de la plataforma: 1 en rojo (Últimas 24 h)");
  expect(mail.text).toContain("Mail de invitación");
  expect(mail.text).toContain("Tablero: https://backoffice.example/gc-fitness/admin/health?window=24h");
  expect(mail.html).toContain("Mail de invitación");
});

it("red board but SMTP not configured → 503 smtp-disabled (the digest is not silently lost)", async () => {
  mockLoad.mockResolvedValue(RED);
  mockSend.mockResolvedValue({ ok: false, reason: "disabled" });
  const res = await GET(req("Bearer s3cret"));
  expect(res.status).toBe(503);
  await expect(res.json()).resolves.toEqual({ skipped: "smtp-disabled", red: 1 });
});

it("a transport failure for one recipient is counted, not thrown", async () => {
  mockLoad.mockResolvedValue(RED);
  mockSend.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "failed", detail: "535 bad credentials" });
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  const res = await GET(req("Bearer s3cret"));
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toEqual({ sent: 1, failed: 1, red: 1 });
  expect(spy).toHaveBeenCalledWith("[health-digest] some sends failed:", "535 bad credentials");
  spy.mockRestore();
});

it("a loader failure is a 500 with the message, not an unhandled rejection", async () => {
  mockLoad.mockRejectedValue(new Error("token mint failed"));
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  const res = await GET(req("Bearer s3cret"));
  expect(res.status).toBe(500);
  await expect(res.json()).resolves.toEqual({ error: "load failed", message: "token mint failed" });
  expect(mockSend).not.toHaveBeenCalled();
  spy.mockRestore();
});
