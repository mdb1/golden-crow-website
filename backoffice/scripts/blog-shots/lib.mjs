// Helpers compartidos por capture.mjs: sesión de coach contra el emulador de Auth y el
// navegador. Nada de esto habla con producción: el emulador se exige por variable.
import { chromium } from "playwright-core";

export const BASE_URL = process.env.BLOG_SHOTS_BASE_URL ?? "http://localhost:3417";
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT_ID = process.env.GCLOUD_PROJECT ?? "gcfitness-3476b";

if (!AUTH_HOST || !/^(localhost|127\.0\.0\.1)[:]/.test(AUTH_HOST)) {
  console.error(`[blog-shots] FIREBASE_AUTH_EMULATOR_HOST="${AUTH_HOST ?? ""}" no es un emulador local`);
  process.exit(1);
}

const authURL = (path) => `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/${path}`;

/** ID token del emulador para `uid` (le pone una contraseña de fixture y entra con ella). */
export async function emulatorIdToken(uid, email) {
  const password = "blog-shots-fixture";
  const upd = await fetch(authURL(`projects/${PROJECT_ID}/accounts:update`), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer owner" },
    body: JSON.stringify({ localId: uid, password }),
  });
  if (!upd.ok) throw new Error(`accounts:update ${upd.status} ${await upd.text()}`);
  const res = await fetch(authURL("accounts:signInWithPassword?key=fake-api-key"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (!res.ok) throw new Error(`signInWithPassword ${res.status} ${await res.text()}`);
  return (await res.json()).idToken;
}

export function chromePath() {
  return process.env.BLOG_SHOTS_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
}

export async function launch() {
  return chromium.launch({ executablePath: chromePath(), headless: true });
}

/** Contexto 1440×900, tema claro, idioma `locale`, con la cookie de sesión del coach. */
export async function coachContext(browser, { locale, uid, email }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: locale === "es" ? "es-AR" : "en-US",
    timezoneId: process.env.TZ ?? "America/Argentina/Buenos_Aires",
  });
  const { hostname } = new URL(BASE_URL);
  await context.addCookies([{ name: "NEXT_LOCALE", value: locale, domain: hostname, path: "/" }]);
  if (uid) {
    const idToken = await emulatorIdToken(uid, email);
    const res = await context.request.post(`${BASE_URL}/api/gc-fitness/login`, {
      headers: { authorization: `Bearer ${idToken}` },
    });
    if (!res.ok()) throw new Error(`/api/gc-fitness/login → ${res.status()} ${await res.text()}`);
  }
  return context;
}
