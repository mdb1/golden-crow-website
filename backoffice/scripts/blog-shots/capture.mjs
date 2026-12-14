// Capturas del panel web para el blog de Corvo (#582).
//
//   node capture.mjs --locale es|en --out <dir-raw> [--only <slug|nombre>[,…]] [--site <url>]
//
// Entra como el coach del fixture de marketing (Nicolás) contra un `next dev` que habla con
// los EMULADORES (ver run.sh) y guarda `<out>/<slug>/<NN-pantalla>-web-<locale>.png` a
// 1440×900, tema claro. Cada captura sabe a qué pantalla ir y qué estado armar (abrir un
// modal, elegir días, scrollear a una sección): está escrita contra el texto que el post
// describe. La calculadora de precios es del sitio público (pocket-genes), por eso `--site`.
//
// Las capturas que dependen de otras (03-editar-recurrencia necesita la serie que crea
// 02-asignar-una-rutina) van en orden y se saltean juntas.
import fs from "node:fs";
import path from "node:path";
import { BASE_URL, coachContext, launch } from "./lib.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, arg, i, all) => (arg.startsWith("--") ? [...acc, [arg.slice(2), all[i + 1]?.startsWith("--") ? true : all[i + 1] ?? true]] : acc), []),
);
const LOCALE = args.locale === "en" ? "en" : "es";
const OUT = path.resolve(args.out ?? "blog-raw");
const ONLY = typeof args.only === "string" ? args.only.split(",") : null;
const SITE = typeof args.site === "string" ? args.site.replace(/\/$/, "") : null;
const COACH = { uid: "uid-mkt-coach", email: "nicolas@goldencrowvs.com" };
const MARTINA = "uid-mkt-client";

const messages = JSON.parse(fs.readFileSync(new URL(`../../messages/${LOCALE}.json`, import.meta.url), "utf8"));
/** Texto del catálogo de next-intl del idioma de la corrida (`clients.view.list`). */
const t = (key, vars = {}) => {
  const value = key.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), messages);
  if (typeof value !== "string") throw new Error(`clave de i18n inexistente: ${key}`);
  return value.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const L = (es, en) => (LOCALE === "en" ? en : es);

function civilDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.TZ ?? "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
/** El próximo lunes (o hoy si es lunes), como YYYY-MM-DD. */
function nextMonday() {
  for (let i = 1; i <= 7; i += 1) {
    const civil = civilDate(i);
    if (new Date(`${civil}T12:00:00Z`).getUTCDay() === 1) return civil;
  }
  return civilDate(1);
}

// ── helpers de página ──────────────────────────────────────────────────────────────
async function settle(page, ms = 1200) {
  await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}
async function go(page, route) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle", timeout: 240_000 });
  await settle(page);
}
/** Lleva `locator` a `offset` px del borde de arriba de la ventana. */
async function scrollToTop(locator, offset = 24) {
  await locator.first().evaluate((el, off) => {
    const y = el.getBoundingClientRect().top + window.scrollY - off;
    window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
  }, offset);
  await locator.page().waitForTimeout(600);
}
const dialog = (page) => page.locator("[role=dialog]").last();

/** Agrega filas de porción (`[grupo, cantidad]`) en la sección `<prefix>-portions` (#654). */
async function fillPortions(page, prefix, rows) {
  for (const [index, [group, count]] of rows.entries()) {
    await page.getByTestId(`${prefix}-add-portion`).click();
    await page.getByTestId(`${prefix}-portion-${index}-count`).fill(LOCALE === "es" ? count.replace(".", ",") : count);
    if (group !== "protein") {
      await page.getByTestId(`${prefix}-portion-${index}-group`).click();
      await page.getByRole("option", { name: portionLabel(group), exact: true }).click();
    }
  }
}
const PORTION_LABELS = {
  protein: ["Proteína", "Protein"], carbs: ["Carbohidrato", "Carb"], fat: ["Grasa", "Fat"],
  dairy: ["Lácteo", "Dairy"], fruit: ["Fruta", "Fruit"], vegetable: ["Verdura", "Vegetable"], other: ["Otro", "Other"],
};
const portionLabel = (group) => PORTION_LABELS[group][LOCALE === "en" ? 1 : 0];

// ── las capturas ──────────────────────────────────────────────────────────────────
// `name` sin el sufijo de idioma; el archivo es `<name>-<locale>.png`.
const SHOTS = [
  { slug: "coaches-empezar", name: "01-login-portal-web", anonymous: true, async run(page) {
    await go(page, "/gc-fitness/login");
  } },
  { slug: "coaches-empezar", name: "02-inicio-portal-web", async run(page) {
    await go(page, "/gc-fitness/dashboard");
  } },
  { slug: "coaches-hoy-y-atencion", name: "03-inicio-web", async run(page) {
    await go(page, "/gc-fitness/dashboard");
    await scrollToTop(page.getByText(t("dashboard.attentionTodayTitle", { count: 0 }).replace(/\s*\(.*$/, ""), { exact: false }), 120);
  } },
  { slug: "coaches-empezar", name: "03-ficha-cliente-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}`);
  } },
  { slug: "coaches-seguimiento", name: "01-ficha-cliente-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}`);
    await scrollToTop(page.locator("main h1").first(), 24);
    await page.mouse.wheel(0, 220);
    await page.waitForTimeout(600);
  } },
  { slug: "coaches-corvo-ia", name: "04-resumen-semana-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}`);
    await scrollToTop(page.getByText(t("clients.detail.aiSummary.title"), { exact: true }), 140);
  } },
  { slug: "coaches-seguimiento", name: "04-progreso-ejercicio-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}`);
    const e1rm = page.getByText(t("clients.exerciseProgress.metricE1rm"), { exact: true }).first();
    await scrollToTop(e1rm, 110);
    await e1rm.click();
    await settle(page, 900);
  } },
  { slug: "coaches-habitos", name: "04-adherencia-ficha-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}`);
    await scrollToTop(page.locator("#habitos"), 70);
  } },
  { slug: "coaches-nutricion", name: "02-fases-nutricion-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}/nutricion`);
  } },
  { slug: "coaches-nutricion", name: "01-editor-plan-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}/nutricion/mkt-plan-nutricion/editar`);
    // Arriba está el «qué querés editar» de la fase; el post muestra el objetivo y las comidas.
    await scrollToTop(page.getByText(t("clients.detail.nutrition.dailyTargets"), { exact: true }), 24);
  } },
  // website#654 — porciones por grupo. Arman el estado en el navegador (nada se guarda).
  { slug: "coaches-nutricion", name: "05-porciones-comida-web", async run(page) {
    await go(page, "/gc-fitness/library?tab=nutrition");
    await page.getByTestId("nutrition-library-create").click();
    await page.getByTestId("nutrition-meal-name").fill(L("Desayuno por porciones", "Breakfast by portions"));
    await fillPortions(page, "nutrition-meal", [["protein", "1"], ["carbs", "1"], ["fat", "0.5"], ["dairy", "1"]]);
    await page.getByTestId("nutrition-meal-portions-note").fill(L(
      "1 proteína = 2 huevos o 150 g de yogur griego\n1 carbohidrato = 40 g de avena, 2 tostadas o 1 batata chica\n1 grasa = 10 almendras o 1/4 de palta",
      "1 protein = 2 eggs or 150 g of Greek yogurt\n1 carb = 40 g of oats, 2 slices of toast or 1 small sweet potato\n1 fat = 10 almonds or 1/4 avocado",
    ));
    // El diálogo scrollea por dentro: centrar la sección de porciones en él.
    await page.getByTestId("nutrition-meal-portions").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await page.waitForTimeout(600);
  } },
  { slug: "coaches-nutricion", name: "06-porciones-asignar-web", async run(page) {
    await go(page, `/gc-fitness/clients/${MARTINA}/nutricion/asignar`);
    await page.getByLabel(t("clients.detail.nutrition.planName")).first().fill(L("Plan por porciones", "Portion plan"));
    await page.locator("input[id^=meal-name-]").first().fill(L("Desayuno", "Breakfast"));
    await fillPortions(page, "meal-0", [["protein", "1"], ["carbs", "1"], ["fat", "0.5"]]);
    await page.getByTestId("meal-0-portions-note").fill(L(
      "1 proteína = 2 huevos o 150 g de yogur; 1 carbohidrato = avena, arroz, tostadas, batata…",
      "1 protein = 2 eggs or 150 g of yogurt; 1 carb = oats, rice, toast, sweet potato…",
    ));
    await page.getByTestId("nutrition-portion-guide").fill(L(
      "1 proteína = 100 g de pollo, carne o pescado · 1 carbohidrato = ½ taza de arroz o pasta cocidos · 1 grasa = 1 cda de aceite de oliva",
      "1 protein = 100 g of chicken, beef or fish · 1 carb = ½ cup of cooked rice or pasta · 1 fat = 1 tbsp of olive oil",
    ));
    await scrollToTop(page.getByTestId("meal-0-portions"), 160);
  } },
  { slug: "coaches-precios", name: "02-clientes-portal-web", async run(page) {
    await go(page, "/gc-fitness/clients");
    await page.getByRole("button", { name: t("clients.view.list") }).first().click().catch(() => {});
    await settle(page);
  } },
  { slug: "coaches-invitar-clientes", name: "04-agregar-cliente-web", async run(page) {
    await go(page, "/gc-fitness/clients");
    await page.getByRole("button", { name: t("clients.provisionForm.cardTitle") }).first().click();
    await settle(page, 800);
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: t("clients.provisionForm.submitCta") }) }).last();
    const inputs = form.locator("input");
    await inputs.nth(0).fill("ana.gomez@goldencrowvs.com");
    if ((await inputs.count()) > 1) await inputs.nth(1).fill("Ana Gómez");
    await page.waitForTimeout(400);
  } },
  { slug: "coaches-asignar-rutinas", name: "02-asignar-una-rutina-web", async run(page) {
    await go(page, "/gc-fitness/schedule?clientIds=uid-mkt-joaquin");
    const monday = nextMonday();
    await page.getByRole("button", { name: t("schedule.calendar.addOnAria", { date: monday }) }).click();
    await page.waitForTimeout(500);
    await page.getByText(t("schedule.calendar.addMenuWorkout"), { exact: true }).last().click();
    await settle(page, 1000);
    await dialog(page).locator("button", { hasText: t("schedule.assignModal.templatePlaceholder") }).click();
    await page.getByRole("option", { name: /Full Leg Day|Pierna Completa/ }).click();
    await settle(page, 1200);
    await dialog(page).locator("button", { hasText: t("schedule.assignModal.modeOnce") }).click();
    await page.getByRole("option", { name: t("schedule.assignModal.modeWeekly") }).click();
    await page.waitForTimeout(500);
    for (const day of ["wed", "fri"]) {
      await dialog(page).getByRole("button", { name: t(`schedule.weekGrid.daysShort.${day}`), exact: true }).click();
    }
    await page.waitForTimeout(600);
  } },
  { slug: "coaches-asignar-rutinas", name: "03-editar-recurrencia-web", dependsOn: "02-asignar-una-rutina-web", async run(page, ctx, previous) {
    // Sigue en el modal de 02: asigna, y abre la serie recién creada.
    await dialog(previous).getByRole("button", { name: t("schedule.assignModal.submit"), exact: true }).click();
    await settle(previous, 2500);
    await go(page, "/gc-fitness/schedule?clientIds=uid-mkt-joaquin");
    await page.getByText(/Full Leg Day|Pierna Completa/).first().click();
    await settle(page, 1000);
    await page.getByRole("button", { name: "Editar recurrencia" }).click();
    await settle(page, 1000);
  } },
  { slug: "coaches-asignar-rutinas", name: "05-actividad-reciente-web", async run(page) {
    await go(page, "/gc-fitness/recent-logs");
    await page.getByRole("button", { name: t("common.selectAll") }).first().click();
    await settle(page, 1500);
    // Sólo entrenamientos: el de Tomás en curso y los terminados, con sus series.
    await page.getByRole("button", { name: t("recentLogs.workoutsTab"), exact: true }).first().click();
    await settle(page, 2500);
  } },
  { slug: "coaches-biblioteca-y-generador", name: "01-rutinas-portal-web", async run(page) {
    await go(page, "/gc-fitness/library?tab=workouts");
  } },
  { slug: "coaches-biblioteca-y-generador", name: "02-editor-rutina-web", async run(page) {
    await go(page, "/gc-fitness/templates/blog-torso-superseries/edit");
    await scrollToTop(page.getByText(t("templates.form.builderEyebrow"), { exact: false }), 24);
  } },
  { slug: "coaches-biblioteca-y-generador", name: "03-generador-web", async run(page) {
    await go(page, "/gc-fitness/templates/generate");
    await page.getByRole("button", { name: L("Gimnasio completo", "Full gym"), exact: true }).click();
    await page.waitForTimeout(700);
  } },
  { slug: "coaches-chat", name: "03-respuestas-rapidas-web", async run(page) {
    await go(page, "/gc-fitness/settings");
    // En Configuración es una fila colapsada («5 guardadas ›»): se abre el formulario.
    await page.getByText(t("settings.quickReplies.title"), { exact: true }).first().click();
    await settle(page, 1000);
    const form = page.getByText(t("settings.quickRepliesForm.addCta"), { exact: true }).first();
    if (await form.isVisible().catch(() => false)) await scrollToTop(page.getByText(t("settings.quickReplies.title"), { exact: true }).last(), 60);
  } },
  { slug: "coaches-cobros", name: "04-tablero-de-cobros-web", async run(page) {
    await go(page, "/gc-fitness/payments");
    await page.getByRole("tab", { name: t("payments.dashboard.tab") }).or(page.getByRole("button", { name: t("payments.dashboard.tab"), exact: true })).first().click();
    await settle(page, 2000);
  } },
  { slug: "coaches-desafios", name: "05-desafios-web", async run(page) {
    await go(page, "/gc-fitness/challenges");
    await scrollToTop(page.getByText(L("Diciembre sin faltar", "No-skip December")), 140);
  } },
  { slug: "coaches-habitos", name: "03-nuevo-habito-web", async run(page) {
    await go(page, "/gc-fitness/habits/new");
    await page.locator("input[name=name], input").first().fill(L("Caminar 8.000 pasos", "Walk 8,000 steps"));
    await page.getByText(t("habits.form.reminderToggleLabel"), { exact: true }).click();
    await page.waitForTimeout(500);
    await page.locator("input[type=time]").first().fill("08:00").catch(() => {});
    await page.locator("input[type=time]").first().blur().catch(() => {});
    await page.mouse.click(1300, 860);
    await page.waitForTimeout(500);
  } },
  { slug: "coaches-sesion-en-vivo", name: "04-entrenamiento-en-vivo-web", async run(page) {
    await go(page, "/gc-fitness/dashboard");
    // La sesión en curso de Tomás (fixture) aparece en el menú, bajo «Entrenamiento en vivo».
    await page.getByRole("link", { name: /Tomás Aguirre/ }).first().click();
    await settle(page, 2000);
  } },
  { slug: "coaches-precios", name: "01-calculadora-precios-web", site: true, anonymous: true, async run(page) {
    await page.goto(`${SITE}${L("/gc-fitness/precios/", "/en/gc-fitness/pricing/")}`, { waitUntil: "networkidle" });
    await settle(page, 800);
    await scrollToTop(page.locator("[data-pricing-calculator], #calculadora, #calculator").first(), 130).catch(() => {});
  } },
];

const HIDE_DEV_UI = "nextjs-portal, [data-nextjs-toast], [data-next-badge-root] { display: none !important; }";

async function main() {
  const browser = await launch();
  const results = { ok: [], failed: [], skipped: [] };
  const coach = await coachContext(browser, { locale: LOCALE, ...COACH });
  const anon = await coachContext(browser, { locale: LOCALE });
  for (const ctx of [coach, anon]) await ctx.addInitScript((css) => {
    const add = () => { const s = document.createElement("style"); s.textContent = css; document.documentElement.appendChild(s); };
    if (document.documentElement) add(); else document.addEventListener("DOMContentLoaded", add);
  }, HIDE_DEV_UI);

  const pages = new Map();
  for (const shot of SHOTS) {
    if (ONLY && !ONLY.some((o) => o === shot.slug || o === shot.name)) continue;
    if (shot.site && !SITE) { results.skipped.push(`${shot.slug}/${shot.name} (sin --site)`); continue; }
    if (shot.dependsOn && !pages.has(shot.dependsOn)) { results.skipped.push(`${shot.slug}/${shot.name} (depende de ${shot.dependsOn})`); continue; }
    const page = await (shot.anonymous ? anon : coach).newPage();
    const file = path.join(OUT, shot.slug, `${shot.name}-${LOCALE}.png`);
    try {
      await shot.run(page, coach, pages.get(shot.dependsOn));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await page.screenshot({ path: file });
      results.ok.push(file);
      console.log(`  ✓ ${path.relative(OUT, file)}`);
      pages.set(shot.name, page);
    } catch (error) {
      results.failed.push(`${shot.slug}/${shot.name}: ${error.message.split("\n")[0]}`);
      console.log(`  ✘ ${shot.slug}/${shot.name}: ${error.message.split("\n")[0]}`);
      await page.screenshot({ path: `${file}.error.png` }).catch(() => {});
    }
  }
  await browser.close();
  console.log(`[blog-shots] ${LOCALE}: ${results.ok.length} ok · ${results.failed.length} con error · ${results.skipped.length} salteadas`);
  for (const s of results.skipped) console.log(`  salteada ${s}`);
  if (results.failed.length) process.exitCode = 1;
}

await main();
