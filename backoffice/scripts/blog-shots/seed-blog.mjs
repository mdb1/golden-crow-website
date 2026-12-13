// Capturas del blog (#582) — lo que el panel web necesita ENCIMA del fixture de marketing de
// gc-fitness (`scripts/marketing/seed-marketing.mjs` con GC_MKT_COACH=1).
//
// Ese fixture se armó para las capturas del TELÉFONO (cliente y modo coach). El panel tiene
// pantallas que la app no tiene, y sin esto salen en su estado vacío:
//   · Pagos ▸ Tablero: sin planes ni pagos, todo en $0 → 3 planes, 12 meses de cobros;
//   · Desafíos: «No tenés desafíos en curso» → uno en curso con posiciones y uno terminado;
//   · Resumen de la semana (IA): «Todavía no hay resumen» → el de esta semana de Martina
//     (ver nota en `seedWeeklySummary`);
//   · Clientes: el post de precios habla de «doce clientes activos» → 5 clientes más con
//     actividad de esta semana;
//   · Configuración ▸ Respuestas rápidas, etiquetas en las rutinas, una rutina con
//     superserie, opciones en las comidas del plan y una fase de nutrición anterior.
//
// Mismo idioma que el fixture base (`GC_MKT_LANG=es|en`): los textos libres van en UN idioma,
// como los de un coach real. Sólo habla con emuladores: se niega a correr si no.
import { createRequire } from "node:module";

const require = createRequire(new URL("../../package.json", import.meta.url));
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");

for (const name of ["FIREBASE_AUTH_EMULATOR_HOST", "FIRESTORE_EMULATOR_HOST"]) {
  const host = process.env[name];
  if (!host || !/^(localhost|127\.0\.0\.1)\b/.test(host)) {
    console.error(`[seed-blog] ${name}="${host ?? ""}" no es un emulador local; no corro.`);
    process.exit(1);
  }
}

const PROJECT_ID = process.env.GCLOUD_PROJECT ?? "gcfitness-3476b";
const TZ = process.env.GC_TEST_TZ ?? "America/Argentina/Buenos_Aires";
const LANG = process.env.GC_MKT_LANG === "en" ? "en" : "es";
const T = (es, en) => (LANG === "en" ? en : es);
const COACH = "uid-mkt-coach";
const MARTINA = "uid-mkt-client";

initializeApp({ projectId: PROJECT_ID });
const auth = getAuth();
const db = getFirestore();

function civilDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const daysAgo = (n, hour = 18) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 30, 0, 0);
  return d;
};
const addMonthsCivil = (civil, months) => {
  const [y, m, d] = civil.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, Math.min(d, 28)));
  return date.toISOString().slice(0, 10);
};
// Twin de `isoWeekKey` (backoffice coach-ai-summary-model.ts).
function isoWeekKey(civil) {
  const [y, m, d] = civil.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - weekday + 3);
  const isoYear = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3);
  const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

// ── 5 clientes más: 12 en el plantel, todos con actividad esta semana ────────────
const EXTRA_CLIENTS = [
  { uid: "uid-mkt-camila", email: "camila@goldencrowvs.com", displayName: "Camila Torres", since: 330 },
  { uid: "uid-mkt-martin", email: "martin@goldencrowvs.com", displayName: "Martín Suárez", since: 260 },
  { uid: "uid-mkt-florencia", email: "florencia@goldencrowvs.com", displayName: "Florencia Díaz", since: 120 },
  { uid: "uid-mkt-agustin", email: "agustin@goldencrowvs.com", displayName: "Agustín Romero", since: 60 },
  { uid: "uid-mkt-paula", email: "paula@goldencrowvs.com", displayName: "Paula Méndez", since: 25 },
];

async function seedExtraClients() {
  const templates = Object.fromEntries(
    (await db.getAll(...["mkt-rutina-empuje", "mkt-rutina-traccion", "mkt-rutina-pierna"].map((id) => db.doc(`workout_templates/${id}`))))
      .map((s) => [s.id, s.data()]),
  );
  const order = ["mkt-rutina-empuje", "mkt-rutina-traccion", "mkt-rutina-pierna"];
  const batch = db.batch();
  for (const [i, c] of EXTRA_CLIENTS.entries()) {
    await auth.createUser({ uid: c.uid, email: c.email, emailVerified: true, displayName: c.displayName });
    await auth.setCustomUserClaims(c.uid, { role: "client", coachId: COACH });
    batch.set(db.doc(`users/${c.uid}`), {
      uid: c.uid, email: c.email, displayName: c.displayName, photoURL: null,
      role: "client", coachId: COACH, coachDisplayName: "Nicolás Ferrer", timezone: TZ, deleted: false,
      entitlement: { tier: "premium", source: "marketing-seed" },
      completedOnboardingSteps: ["signedIn", "coachIntent", "profileSetup"],
      createdAt: daysAgo(c.since), updatedAt: daysAgo(1),
    });
    // Un entreno hecho en los últimos días y el próximo agendado: activos, sin alertas.
    for (const [k, offset] of [[0, -(1 + (i % 3))], [1, 2 + (i % 2)]]) {
      const templateId = order[(i + k) % order.length];
      const tpl = templates[templateId];
      const date = civilDate(offset);
      const id = `asg-${c.uid}-${date.replaceAll("-", "")}-blog-${templateId}`;
      const snapshot = { name: tpl.name, tag: "custom", version: 1, exercises: tpl.exercises };
      const done = offset < 0;
      batch.set(db.doc(`workout_assignments/${id}`), {
        clientId: c.uid, trainerId: COACH, templateId, templateSnapshot: snapshot,
        scheduledFor: date, scheduledTime: "08:00", status: done ? "completed" : "scheduled", selfAssigned: false,
        createdAt: daysAgo(14), updatedAt: daysAgo(14),
      });
      if (done) {
        const startedAt = daysAgo(-offset, 8);
        const sets = [];
        let volume = 0;
        for (const e of tpl.exercises) {
          for (let s = 0; s < e.sets; s += 1) {
            const when = new Date(startedAt.getTime() + (sets.length + 1) * 150_000);
            const kg = e.weightBySetKg?.[s] ?? 0;
            sets.push({ id: `blog-${id}-${e.exerciseId}-${s}`, exerciseId: e.exerciseId, set_index: s,
              weight_kg: kg, reps: e.reps, completed_at: when, is_warmup: false, client_logged_at: when });
            volume += kg * e.reps;
          }
        }
        const completedAt = new Date(startedAt.getTime() + (sets.length + 2) * 150_000);
        batch.set(db.doc(`workout_logs/log-${id}`), {
          clientId: c.uid, trainerId: COACH, assignment_id: id, templateSnapshot: snapshot, status: "completed",
          sets, prs: [], total_volume_kg: Math.round(volume),
          duration_seconds: Math.round((completedAt - startedAt) / 1000),
          startedAt, completedAt, createdAt: startedAt, updatedAt: completedAt,
        });
      }
    }
  }
  await batch.commit();
}

// ── Pagos: 3 planes, el plan vigente de cada cliente y 12 meses de cobros ────────
const PLANS = [
  { id: "blog-plan-online", name: T("Online mensual", "Monthly online"), kind: "monthly", modality: "online", amount: 45000, periodMonths: 1 },
  { id: "blog-plan-presencial", name: T("Presencial 2× semana", "In person 2× a week"), kind: "monthly", modality: "in_person", amount: 70000, periodMonths: 1 },
  { id: "blog-plan-trimestral", name: T("Pack 3 meses online", "3-month online pack"), kind: "months_pack", modality: "online", amount: 120000, periodMonths: 3 },
];
// [uid, since (días), plan, método, estado buscado]
const BILLING = [
  [MARTINA, 240, "blog-plan-presencial", "transfer", "ok"],
  ["uid-mkt-lucia", 410, "blog-plan-presencial", "mercadopago", "ok"],
  ["uid-mkt-tomas", 300, "blog-plan-online", "transfer", "dueSoon"],
  ["uid-mkt-sofia", 190, "blog-plan-trimestral", "mercadopago", "ok"],
  ["uid-mkt-diego", 150, "blog-plan-online", "cash", "churned"],
  ["uid-mkt-valentina", 95, "blog-plan-online", "mercadopago", "overdue"],
  ["uid-mkt-joaquin", 4, "blog-plan-online", "transfer", "ok"],
  ["uid-mkt-camila", 330, "blog-plan-presencial", "cash", "ok"],
  ["uid-mkt-martin", 260, "blog-plan-online", "card", "ok"],
  ["uid-mkt-florencia", 120, "blog-plan-online", "mercadopago", "dueSoon"],
  ["uid-mkt-agustin", 60, "blog-plan-presencial", "transfer", "ok"],
  ["uid-mkt-paula", 25, "blog-plan-online", "mercadopago", "ok"],
];

async function seedBilling() {
  const today = civilDate(0);
  const batch = db.batch();
  for (const p of PLANS) {
    batch.set(db.doc(`coach_payment_plans/${p.id}`), {
      coachId: COACH, name: p.name, kind: p.kind, modality: p.modality, amount: p.amount, currency: "ARS",
      periodMonths: p.periodMonths, classCount: null, description: null, archived: false,
      createdAt: daysAgo(420), updatedAt: daysAgo(200),
    });
  }
  let payments = 0;
  for (const [uid, since, planId, method, state] of BILLING) {
    const plan = PLANS.find((p) => p.id === planId);
    const start = civilDate(-since);
    // Cobros cada `periodMonths` desde el alta. Diego dejó de pagar hace ~2 meses (baja);
    // Valentina debe el último (vencido); Tomás y Florencia vencen esta semana.
    // Cada cliente paga el mismo día del mes (entre el 1 y el 10, así el cobro de este mes
    // ya entró); los que «vencen pronto» pagan unos días después de hoy.
    const day = state === "dueSoon" ? Number(today.slice(8)) + 1 + (uid.length % 3) : 1 + ((since * 7) % 10);
    let paid = `${start.slice(0, 8)}${String(Math.min(day, 28)).padStart(2, "0")}`;
    if (paid < start) paid = addMonthsCivil(paid, 1);
    let lastPaid = null;
    const stopBefore = state === "churned" ? civilDate(-75) : state === "overdue" ? civilDate(-25) : state === "dueSoon" ? civilDate(-20) : today;
    let n = 0;
    while (paid <= stopBefore) {
      // Hubo un aumento hace 5 meses: antes, el 85 % del precio de hoy.
      const amount = paid < civilDate(-150) ? Math.round((plan.amount * 0.85) / 500) * 500 : plan.amount;
      batch.set(db.doc(`client_payments/blog-${uid}-${n}`), {
        coachId: COACH, clientId: uid, amount, currency: "ARS", paidCivil: paid,
        method: n % 5 === 4 && method !== "cash" ? "cash" : method, methodNote: null,
        covers: { kind: "months", months: plan.periodMonths, classes: null },
        planId, planName: plan.name, note: null,
        createdAt: Timestamp.fromDate(new Date(`${paid}T15:00:00Z`)), voidedAt: null,
      });
      lastPaid = { civil: paid, amount };
      payments += 1;
      n += 1;
      paid = addMonthsCivil(paid, plan.periodMonths);
    }
    batch.set(db.doc(`client_billing/${COACH}_${uid}`), {
      coachId: COACH, clientId: uid, planId,
      plan: { name: plan.name, kind: plan.kind, modality: plan.modality, amount: plan.amount, currency: "ARS",
        periodMonths: plan.periodMonths, classCount: null, description: null },
      amount: plan.amount, startCivil: start, nextDueCivil: lastPaid ? addMonthsCivil(lastPaid.civil, plan.periodMonths) : start,
      classesRemaining: null, reminderDaysBefore: 3,
      lastPaymentCivil: lastPaid?.civil ?? null, lastPaymentAmount: lastPaid?.amount ?? null,
      createdAt: daysAgo(since), updatedAt: daysAgo(1),
    });
  }
  await batch.commit();
  return payments;
}

// ── Desafíos: uno en curso con posiciones y uno terminado ────────────────────────
async function seedChallenges() {
  const roster = [MARTINA, "uid-mkt-lucia", "uid-mkt-tomas", "uid-mkt-sofia", "uid-mkt-diego", "uid-mkt-valentina",
    "uid-mkt-joaquin", ...EXTRA_CLIENTS.map((c) => c.uid)];
  const names = Object.fromEntries((await db.getAll(...roster.map((u) => db.doc(`users/${u}`)))).map((s) => [s.id, s.get("displayName")]));
  const member = (uid, status, progress, extra = {}) => ({
    status, progress, completedAt: null, joinedAt: status === "joined" ? Timestamp.fromDate(daysAgo(9)) : null,
    invitedBy: COACH, handle: "", displayName: status === "joined" ? names[uid] ?? "" : "", photoURL: null, ...extra,
  });
  const live = {
    [MARTINA]: member(MARTINA, "joined", 9), "uid-mkt-lucia": member("uid-mkt-lucia", "joined", 10),
    "uid-mkt-tomas": member("uid-mkt-tomas", "joined", 7), "uid-mkt-sofia": member("uid-mkt-sofia", "joined", 7),
    "uid-mkt-camila": member("uid-mkt-camila", "joined", 6), "uid-mkt-martin": member("uid-mkt-martin", "joined", 5),
    "uid-mkt-agustin": member("uid-mkt-agustin", "joined", 4), "uid-mkt-paula": member("uid-mkt-paula", "joined", 3),
    "uid-mkt-valentina": member("uid-mkt-valentina", "joined", 2), "uid-mkt-florencia": member("uid-mkt-florencia", "invited", 0),
    "uid-mkt-diego": member("uid-mkt-diego", "invited", 0), "uid-mkt-joaquin": member("uid-mkt-joaquin", "invited", 0),
  };
  const start = new Date(`${civilDate(-12)}T03:00:00Z`);
  const end = new Date(`${civilDate(19)}T03:00:00Z`);
  const batch = db.batch();
  batch.set(db.doc("social_challenges/blog-desafio-diciembre"), {
    origin: "coach", creatorUid: COACH, name: T("Diciembre sin faltar", "No-skip December"),
    kind: "workouts", cadence: "total", target: 16, durationDays: 31,
    startsAt: Timestamp.fromDate(start), endsAt: Timestamp.fromDate(end), timezone: TZ, status: "active",
    memberUids: roster, members: live, hidden: false, startPushPending: false,
    createdAt: Timestamp.fromDate(daysAgo(14)), updatedAt: Timestamp.fromDate(daysAgo(0)),
  });
  const ended = {};
  for (const [uid, kg] of [[MARTINA, 41250], ["uid-mkt-lucia", 52800], ["uid-mkt-tomas", 38900], ["uid-mkt-camila", 30100], ["uid-mkt-sofia", 27450]]) {
    ended[uid] = member(uid, "joined", kg, { joinedAt: Timestamp.fromDate(daysAgo(44)) });
  }
  batch.set(db.doc("social_challenges/blog-desafio-noviembre"), {
    origin: "coach", creatorUid: COACH, name: T("Noviembre: a mover kilos", "November tonnage push"),
    kind: "volume", cadence: "total", target: 50000, durationDays: 30,
    startsAt: Timestamp.fromDate(new Date(`${civilDate(-43)}T03:00:00Z`)), endsAt: Timestamp.fromDate(new Date(`${civilDate(-13)}T03:00:00Z`)),
    timezone: TZ, status: "ended", memberUids: Object.keys(ended), members: ended, hidden: false, startPushPending: false,
    createdAt: Timestamp.fromDate(daysAgo(45)), updatedAt: Timestamp.fromDate(daysAgo(13)),
  });
  await batch.commit();
}

// ── Resumen de la semana (IA) de Martina ─────────────────────────────────────────
//
// ⚠️ En producción lo escribe SOLO el callable `coachWeeklySummary` (Claude sobre los datos
// del cliente). Acá no hay Functions ni key de Anthropic, así que el doc lo trae el fixture.
// El texto se redactó con IA a partir de lo que el fixture de marketing siembra para Martina
// (adherencia, volumen, récords de sentadilla y press, hábitos y nutrición de estos 7 días),
// con la forma exacta del callable — nada que la ficha no muestre al lado.
async function seedWeeklySummary() {
  const today = civilDate(0);
  const week = isoWeekKey(today);
  const sections = LANG === "en"
    ? [
        { key: "adherence", title: "Adherence", text: "3 of 3 scheduled sessions done (Push, Full Leg Day, Pull), all within a day of the plan." },
        { key: "volume", title: "Volume", text: "Weekly volume is back to pre-deload levels: legs 12 sets and back 13, inside the 12–20 target zone. Chest is under target (4 sets)." },
        { key: "prs", title: "Records", text: "New squat best: 89.5 kg × 5 (est. 1RM 104 kg). Bench press up to 68.5 kg × 8." },
        { key: "habits", title: "Habits", text: "94% of habits completed over 7 days; the 140 g protein habit is the one she skips most." },
        { key: "nutrition", title: "Nutrition", text: "75% of meals on plan. Dinners are the weak spot (2 missed, «ate out»)." },
        { key: "bodyWeight", title: "Body weight", text: "62.4 kg, −0.4 kg this week and −1.4 kg in 4 weeks: a steady recomposition pace." },
      ]
    : [
        { key: "adherence", title: "Adherencia", text: "Hizo los 3 entrenamientos agendados (Empuje, Pierna completa y Tracción), todos dentro del día previsto o el siguiente." },
        { key: "volume", title: "Volumen", text: "El volumen volvió al nivel previo a la descarga: piernas 12 series y espalda 13, dentro de la zona de 12–20. Pecho quedó por debajo (4 series)." },
        { key: "prs", title: "Récords", text: "Nuevo récord en sentadilla: 89,5 kg × 5 (1RM estimado 104 kg). En press de banca llegó a 68,5 kg × 8." },
        { key: "habits", title: "Hábitos", text: "Cumplió el 94 % de los hábitos en 7 días; el de 140 g de proteína es el que más saltea." },
        { key: "nutrition", title: "Nutrición", text: "75 % de las comidas según el plan. Las cenas son el punto flojo (2 sin cumplir, «comí afuera»)." },
        { key: "bodyWeight", title: "Peso corporal", text: "62,4 kg, −0,4 kg en la semana y −1,4 kg en 4 semanas: un ritmo de recomposición estable." },
      ];
  await db.doc(`coach_ai_summaries/${COACH}/clients/${MARTINA}/weeks/${week}`).set({
    headline: T("Semana sólida: volvió a cargar después de la descarga y marcó récord en sentadilla.",
      "Solid week: back to full loads after the deload, with a new squat record."),
    sections,
    flags: [
      T("Pecho por debajo de la zona objetivo de series: sumar 2–4 series de empuje.", "Chest is under the target set zone: add 2–4 push sets."),
      T("Revisar las cenas: dos fuera del plan esta semana.", "Look at dinners: two off-plan this week."),
    ],
    isoWeek: week, windowFrom: civilDate(-6), windowTo: today, locale: LANG,
    generatedAt: Timestamp.fromDate(new Date(Date.now() - 40 * 60_000)), model: "fixture",
  });
  await db.doc(`coach_ai_summaries/${COACH}`).set({ usage: { civilDate: today, count: 3 } }, { merge: true });
}

// ── Respuestas rápidas, etiquetas, superserie y nutrición ────────────────────────
async function seedLibraryAndSettings() {
  const batch = db.batch();
  // El catálogo compartido del panel (`listExercisesForViewer`) lee `source in [wger,
  // free-exercise-db]`; con `marketing-seed` el editor de rutinas no resuelve ningún
  // ejercicio. Los 12 del fixture son de wger (mismos GIF que la librería estándar).
  for (const s of await db.collection("exercises").where("source", "==", "marketing-seed").get().then((q) => q.docs)) {
    batch.update(s.ref, { source: "wger" });
  }
  batch.update(db.doc(`users/${COACH}`), {
    chatQuickReplies: [
      T("¡Bien ahí! Mañana descanso activo.", "Nice work! Active rest tomorrow."),
      T("Mandame cómo te sentiste al terminar.", "Tell me how you felt when you finished."),
      T("Subile 2,5 kg la próxima si las reps salen limpias.", "Add 2.5 kg next time if the reps are clean."),
      T("Acordate de cargar el peso del lunes 🙏", "Remember to log your Monday weigh-in 🙏"),
      T("¿Cómo dormiste esta semana?", "How have you been sleeping this week?"),
    ],
  });
  const TAGS = {
    "mkt-rutina-empuje": ["push", "upper"],
    "mkt-rutina-traccion": ["pull", "upper"],
    "mkt-rutina-pierna": ["legs"],
    "mkt-rutina-fullbody": ["full-body"],
  };
  for (const [id, tags] of Object.entries(TAGS)) batch.update(db.doc(`workout_templates/${id}`), { tags, tag: tags[0] });
  // La copia propia del coach (su entreno de hoy) se llama igual que «Tracción»: en la
  // biblioteca se ve como un duplicado.
  batch.update(db.doc("workout_templates/mkt-coach-propia"), {
    name: { es: "Mi tracción de los lunes", en: "My Monday pull day" }, tags: ["pull"], tag: "pull",
  });
  const ex = (exerciseId, es, en, sets, reps, kg, rest, order, supersetGroup) => ({
    exerciseId, name: { es, en }, sets, reps, rest_seconds: rest, weightBySetKg: Array(sets).fill(kg),
    repsBySet: Array(sets).fill(reps), order, metric: "reps", ...(supersetGroup ? { supersetGroup } : {}),
  });
  batch.set(db.doc("workout_templates/blog-torso-superseries"), {
    id: "blog-torso-superseries",
    name: { es: "Torso — Superseries (50 min)", en: "Upper Body — Supersets (50 min)" },
    description: { es: "Pares antagonistas para ganar tiempo sin perder volumen.", en: "Antagonist pairs to save time without losing volume." },
    tag: "upper", tags: ["upper", "supersets"], version: 1,
    exercises: [
      ex("mkt-press-banca", "Press de banca con barra", "Barbell bench press", 4, 8, 67.5, 0, 1, "A"),
      ex("mkt-remo-barra", "Remo con barra", "Barbell bent over row", 4, 10, 60, 120, 2, "A"),
      ex("mkt-press-militar", "Press militar sentado", "Seated overhead press", 3, 10, 40, 0, 3, "B"),
      ex("mkt-jalon-pecho", "Jalón al pecho", "Lat pulldown", 3, 12, 50, 90, 4, "B"),
      ex("mkt-curl-biceps", "Curl de bíceps con mancuernas", "Dumbbell biceps curl", 3, 12, 14, 60, 5),
    ],
    trainerId: COACH, isStandard: false, deleted: false,
    createdAt: Timestamp.fromDate(daysAgo(20)), updatedAt: Timestamp.fromDate(daysAgo(2)),
  });

  // Plan de nutrición: opciones por comida + la fase anterior («Definición»).
  const opt = (id, es, en) => ({ id, text: { es, en } });
  const planRef = db.doc("nutrition_plans/mkt-plan-nutricion");
  const plan = (await planRef.get()).data();
  const OPTIONS = {
    "mkt-meal-desayuno": [opt("o1", "Avena 60 g + yogur griego + banana", "60 g oats + Greek yogurt + banana"), opt("o2", "2 tostadas integrales + 2 huevos + fruta", "2 wholegrain toasts + 2 eggs + fruit")],
    "mkt-meal-almuerzo": [opt("o1", "Pollo 200 g + arroz + ensalada", "200 g chicken + rice + salad"), opt("o2", "Merluza 200 g + puré de calabaza", "200 g hake + pumpkin mash")],
    "mkt-meal-merienda": [opt("o1", "Licuado de proteína + fruta", "Protein shake + fruit"), opt("o2", "Queso untable + 2 galletas de arroz", "Cottage cheese + 2 rice cakes")],
    "mkt-meal-cena": [opt("o1", "Carne magra 180 g + verduras asadas", "180 g lean beef + roasted vegetables"), opt("o2", "Tortilla de 3 huevos + ensalada", "3-egg omelette + salad")],
  };
  const meals = plan.meals.map((m) => ({ ...m, options: OPTIONS[m.mealId] ?? m.options }));
  batch.update(planRef, { meals });
  batch.set(db.doc("nutrition_plans/blog-plan-definicion"), {
    clientId: MARTINA, trainerId: COACH, source: "coach",
    name: { es: "Definición", en: "Cut" }, startsOn: civilDate(-150), endsOn: civilDate(-61),
    targets: { kcal: 1750, proteinG: 140, carbsG: 160, fatG: 55 },
    meals: meals.map((m) => ({ ...m, targets: m.targets ? { ...m.targets, kcal: Math.round(m.targets.kcal * 0.875) } : m.targets })),
    deleted: false, createdAt: Timestamp.fromDate(daysAgo(150)), updatedAt: Timestamp.fromDate(daysAgo(61)),
  });
  await batch.commit();
}

await seedExtraClients();
const payments = await seedBilling();
await seedChallenges();
await seedWeeklySummary();
await seedLibraryAndSettings();
console.log(`[seed-blog] (${LANG}) +${EXTRA_CLIENTS.length} clientes · ${PLANS.length} planes · ${payments} cobros · 2 desafíos · resumen IA · respuestas rápidas · superserie · fases de nutrición`);
