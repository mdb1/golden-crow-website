// __tests__/health-i18n.test.ts
//
// The health dashboard (#566) builds its translation keys from data: flow keys, reason
// keys, statuses, windows and sources. i18n-literal-keys.test.ts cannot check those
// (they count against its dynamic budget), so every member of each list is pinned here
// in BOTH catalogs. Add a key to the code without its two strings and this goes red.

import fs from "node:fs";
import path from "node:path";

import { HEALTH_WINDOWS, type FlowSource, type HealthStatus } from "@/lib/gc-fitness/health/types";

const ROOT = path.join(__dirname, "..", "..", "..", "..");
const catalogs = {
  en: JSON.parse(fs.readFileSync(path.join(ROOT, "messages/en.json"), "utf8")),
  es: JSON.parse(fs.readFileSync(path.join(ROOT, "messages/es.json"), "utf8")),
} as const;

function lookup(catalog: unknown, dotted: string): unknown {
  return dotted.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), catalog);
}

function keysInSource(file: string, pattern: RegExp): string[] {
  const src = fs.readFileSync(path.join(ROOT, "src/lib/gc-fitness/health", file), "utf8");
  return [...new Set([...src.matchAll(pattern)].map((m) => m[1]))];
}

// Reason keys are camelCase `key: "…"` literals in the evaluators (thresholds.ts) and in
// the product-flow builder (flows.ts: `scanCapped`); flow keys are the kebab-case/short
// ids in buildFlows and buildProductFlows (`dropTile("…")`).
const REASON_KEYS = [
  ...keysInSource("thresholds.ts", /key: "([a-zA-Z]+)"/g),
  ...keysInSource("flows.ts", /key: "([a-zA-Z]+)"/g),
  // The per-flow labels of the informational client events (`watch.finish`, gc-fitness#1875).
  ...keysInSource("client-events.ts", /reason: "([a-zA-Z]+)"/g),
  // Pushed by buildFlows on the «Relojes» tiles (gc-fitness#1877), next to the evaluator's own.
  "watchLastFailure",
  "watchInformational",
].filter((k) => k !== "logSample");
// `signin-${platform}` is a template in buildFlows; its three expansions are listed here.
const FLOW_KEYS = [
  ...keysInSource("load-health.ts", /key: "([a-z-]+)"/g),
  "signin-ios",
  "signin-android",
  "signin-web",
  // `watch-${platform}` (gc-fitness#1877): ios = Apple Watch, android = Wear OS.
  "watch-ios",
  "watch-android",
  ...keysInSource("flows.ts", /key: "([a-z-]+)"/g),
  ...keysInSource("flows.ts", /dropTile\("([a-z-]+)"/g),
];
const STATUSES: HealthStatus[] = ["ok", "warn", "crit", "unknown"];
const SOURCES: FlowSource[] = ["inviteMarkers", "identityToolkit", "cloudRun", "firestoreApi", "cloudLogging", "firestore"];

it("found the key lists in the source", () => {
  expect(REASON_KEYS.length).toBeGreaterThanOrEqual(24);
  expect(REASON_KEYS).toEqual(expect.arrayContaining(["flowDrop", "noPrsDetected", "workoutsAbandoned", "scanCapped", "clientWatchFinishInfo", "noWatchEvents", "watchFailures", "watchFailuresCrit"]));
  expect(FLOW_KEYS).toEqual(expect.arrayContaining(["invites", "signin-android", "web-flow-android", "guest-conversion", "firestore-denied", "error-logs"]));
  // The nine product-flow tiles (#566; quick workouts joined with gc-fitness#1777).
  expect(FLOW_KEYS).toEqual(
    expect.arrayContaining([
      "workouts",
      "workouts-abandoned",
      "progressive-overload",
      "quick-workouts",
      "habits",
      "nutrition",
      "progress-photos",
      "body-weight",
      "chat",
    ]),
  );
});

// The page builds these literally but with interpolation values that must exist in both catalogs.
it.each(["en", "es"] as const)("%s: the product-flow detail messages all take {delta}, except the two sampled tiles", (locale) => {
  const items = lookup(catalogs[locale], "admin.health.flows.items") as Record<string, { detail: string }>;
  for (const key of ["workouts", "quick-workouts", "habits", "nutrition", "progress-photos", "body-weight", "chat"]) {
    expect(items[key].detail).toContain("{delta}");
    expect(items[key].detail).toContain("{previous}");
  }
  expect(items["workouts-abandoned"].detail).toContain("{starts}");
  expect(items["progressive-overload"].detail).toContain("{completed}");
  // The quick tile names the denominator too: N quick of M completed.
  expect(items["quick-workouts"].detail).toContain("{completed}");
});

describe.each(["en", "es"] as const)("%s catalog", (locale) => {
  const catalog = catalogs[locale];
  const expectString = (key: string) => {
    const v = lookup(catalog, `admin.health.${key}`);
    expect(typeof v === "string" && v.length > 0 ? "ok" : `missing admin.health.${key}`).toBe("ok");
  };

  it.each(REASON_KEYS)("reasons.%s", (k) => expectString(`reasons.${k}`));
  it.each(FLOW_KEYS)("flows.items.%s.{title,detail}", (k) => {
    expectString(`flows.items.${k}.title`);
    expectString(`flows.items.${k}.detail`);
  });
  it.each(STATUSES)("status.%s", (k) => expectString(`status.${k}`));
  it.each([...HEALTH_WINDOWS])("windows.%s", (k) => expectString(`windows.${k}`));
  it.each(SOURCES)("sources.%s", (k) => expectString(`sources.${k}`));
});
