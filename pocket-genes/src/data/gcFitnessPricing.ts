// Copy de /gc-fitness/precios y /en/gc-fitness/pricing — los precios de Corvo para
// coaches (golden-crow-website #583, épica #580). Misma forma `{ es, en }` que
// `gcFitnessCoaches.ts`.
//
// Reglas del copy, heredadas de `gc-fitness/marketing/NARRATIVA.md`:
// - Decir la verdad (R8): la regla se enuncia como regla, no como «quizás». Los
//   números NO se tipean: salen de `utils/coachPricing.ts`, el mismo módulo que la
//   calculadora y el backoffice, así la página no puede quedar desactualizada.
// - Rioplatense, sin humo: ni «desde», ni asteriscos, ni «consultá por descuentos».
// - La comparación con otras plataformas también se calcula (`coachPricingBreakEven`):
//   dice con cuántos clientes Corvo sale menos, con cuántos empata y que con más
//   pagás más en total. Las dos mitades, no una.
// - Regla vigente (decisión del dueño 2026-12-13, #649): los primeros 3 clientes
//   son gratis y sin plazo — es la forma de probar Corvo — y cada cliente activo
//   desde el 4.º cuesta USD 1 por mes. Los 3 gratis son también el cupo inicial de
//   la cuenta (#650): para sumar más, el coach nos escribe y se lo ampliamos.
import type { Lang } from '../i18n/ui';
import {
  COACH_PRICE_PER_CLIENT_USD,
  FREE_CLIENTS_PER_COACH,
  coachMonthlyPriceUsd,
  coachPricingBreakEven,
  coachPricingBreakdown,
} from '../utils/coachPricing';
import { formatUsd } from '../utils/formatUsd';

/** Tarifa fija mensual de referencia de otras plataformas para coaches (ver research de #583). */
export const MARKET_FIXED_FEE_USD = 25;

/** Cantidades de clientes de la tabla «Ejemplos». */
export const PRICING_EXAMPLE_CLIENTS = [3, 5, 10, 25, 50] as const;

/** Estado inicial de la calculadora (y lo que ve quien navega sin JavaScript). */
export const PRICING_CALCULATOR_DEFAULT_CLIENTS = 10;
export const PRICING_CALCULATOR_MIN_CLIENTS = 1;
export const PRICING_CALCULATOR_MAX_CLIENTS = 100;

export interface PricingFaqItem {
  question: string;
  answer: string;
}

export interface PricingExampleRow {
  clients: number;
  clientsLabel: string;
  monthly: string;
  perClient: string;
}

export interface GCFitnessPricingPageData {
  title: string;
  description: string;
  eyebrow: string;
  /** La regla en una frase. Es el h1. */
  heroTitle: string;
  heroLead: string;
  heroFacts: string[];
  primaryActionLabel: string;
  primaryActionHref: string;
  secondaryActionLabel: string;
  secondaryActionHref: string;

  calculator: {
    eyebrow: string;
    title: string;
    body: string;
    sliderLabel: string;
    /** `{n}` se reemplaza por la cantidad. */
    clientsCount: string;
    totalLabel: string;
    perMonth: string;
    averageLabel: string;
    breakdownLabel: string;
    /** `{n}` clientes gratis, `{total}` subtotal (siempre USD 0). */
    freeLine: string;
    /** `{n}` clientes que se cobran, `{price}` precio unitario, `{total}` subtotal. */
    paidLine: string;
    /** Lo que se muestra cuando todavía no hay clientes que se cobren. */
    paidEmpty: string;
  };

  examples: {
    eyebrow: string;
    title: string;
    body: string;
    columns: [clients: string, monthly: string, perClient: string];
    rows: PricingExampleRow[];
  };

  included: {
    eyebrow: string;
    title: string;
    body: string;
    items: Array<{ title: string; body: string }>;
  };

  activeClient: {
    eyebrow: string;
    title: string;
    body: string[];
  };

  billing: {
    eyebrow: string;
    title: string;
    items: Array<{ title: string; body: string }>;
  };

  comparison: {
    eyebrow: string;
    title: string;
    body: string[];
  };

  faq: {
    eyebrow: string;
    title: string;
    items: PricingFaqItem[];
  };

  ctaTitle: string;
  ctaBody: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel: string;
  ctaSecondaryHref: string;
}

const FREE = FREE_CLIENTS_PER_COACH;
const PRICE = COACH_PRICE_PER_CLIENT_USD;
const FIRST_PAID = FREE + 1;
const breakEven = coachPricingBreakEven(MARKET_FIXED_FEE_USD);
if (breakEven.tieClients === null) {
  // La comparación está escrita para una tarifa con empate exacto. Si cambia la
  // referencia de mercado a un número sin empate, hay que reescribir ese párrafo.
  throw new Error(`MARKET_FIXED_FEE_USD=${MARKET_FIXED_FEE_USD} no empata con ningún número entero de clientes`);
}
const TIE = breakEven.tieClients;
const LAST_CHEAPER = breakEven.lastCheaperClients;

function exampleRows(lang: Lang, clientsWord: (n: number) => string): PricingExampleRow[] {
  return PRICING_EXAMPLE_CLIENTS.map((clients) => {
    const b = coachPricingBreakdown(clients);
    return {
      clients,
      clientsLabel: clientsWord(clients),
      monthly: formatUsd(b.totalUsd, lang),
      perClient: formatUsd(b.averagePerClientUsd, lang),
    };
  });
}

const usdEs = (n: number) => formatUsd(n, 'es');
const usdEn = (n: number) => formatUsd(n, 'en');
/** 4 → «4th», 21 → «21st»: el cobro arranca «desde el cliente N+1» y N podría cambiar. */
function ordinalEn(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th';
  return `${n}${suffix}`;
}
const FIRST_PAID_EN = ordinalEn(FIRST_PAID);

const pages: Record<Lang, GCFitnessPricingPageData> = {
  es: {
    title: `Precios de Corvo para coaches — ${usdEs(PRICE)} por cliente, los primeros ${FREE} gratis`,
    description: `Corvo para coaches cuesta ${usdEs(PRICE)} por cliente activo por mes, y tus primeros ${FREE} clientes son gratis, sin plazo. Sin cargo fijo, sin alta, y tus clientes no pagan nada. Calculá lo tuyo.`,
    eyebrow: 'Precios para coaches',
    heroTitle: `${usdEs(PRICE)} por cliente activo por mes. Los primeros ${FREE}, gratis.`,
    heroLead: `Eso es todo el precio. Tus primeros ${FREE} clientes no se cobran nunca: es la forma de probar Corvo con gente real, sin plazo. No hay cargo fijo, no hay costo de alta y no hay planes con funciones recortadas: desde el cliente ${FIRST_PAID}, pagás por los que entrenaron con vos ese mes, y nada más.`,
    heroFacts: [
      `Tus primeros ${FREE} clientes, gratis y sin plazo: así probás Corvo`,
      `${usdEs(PRICE)} por cada cliente activo desde el ${FIRST_PAID}.º`,
      'Tus clientes no pagan nada: tienen Premium incluido',
    ],
    primaryActionLabel: 'Hablemos',
    primaryActionHref: '/gc-fitness/coaches/#contacto',
    secondaryActionLabel: 'Calculá lo tuyo',
    secondaryActionHref: '#calculadora',

    calculator: {
      eyebrow: 'Calculadora',
      title: '¿Cuánto te sale a vos?',
      body: 'Movés el control y te mostramos el mes: el total, el promedio por cliente y cómo se arma.',
      sliderLabel: 'Clientes activos en el mes',
      clientsCount: '{n} clientes',
      totalLabel: 'Por mes',
      perMonth: 'por mes',
      averageLabel: 'Promedio por cliente',
      breakdownLabel: 'Cómo se arma',
      freeLine: '{n} gratis = {total}',
      paidLine: '{n} × {price} = {total}',
      paidEmpty: `Desde el cliente ${FIRST_PAID}, cada uno suma ${usdEs(PRICE)}.`,
    },

    examples: {
      eyebrow: 'Ejemplos',
      title: 'Cinco carteras, cinco cuentas',
      body: `La regla es la misma siempre: los primeros ${FREE} no se cobran y cada uno de los demás suma ${usdEs(PRICE)}. Con ${FREE} clientes o menos no pagás nada.`,
      columns: ['Clientes activos', 'Por mes', 'Promedio por cliente'],
      rows: exampleRows('es', (n) => `${n} clientes`),
    },

    included: {
      eyebrow: 'Qué incluye',
      title: 'Todo. No hay un plan de arriba.',
      body: `Con tus ${FREE} clientes gratis o con 60 tenés exactamente el mismo Corvo. El precio cambia con tus clientes, no con las funciones.`,
      items: [
        { title: 'Panel web', body: 'Tus clientes, rutinas, hábitos y planes de nutrición, desde la compu.' },
        { title: 'App de coach', body: 'El modo coach en iPhone y Android: tu panel en el bolsillo.' },
        { title: 'Apps de tus clientes', body: 'iPhone, Android, Apple Watch y Wear OS, con Premium incluido.' },
        { title: 'Corvo IA', body: 'El asistente que acompaña a tus clientes entre sesión y sesión.' },
        { title: 'Cobros a tus clientes', body: 'Cobrás tus servicios desde la app, sin otra herramienta.' },
        { title: 'Desafíos', body: 'Entre tus clientes, con tabla de posiciones.' },
        { title: 'Nutrición', body: 'Planes de comidas con check por comida y adherencia.' },
        { title: 'Hábitos', body: 'Con rachas y recordatorios, junto al entrenamiento.' },
      ],
    },

    activeClient: {
      eyebrow: 'Qué es un cliente activo',
      title: 'Entrenó o marcó un hábito en el mes: cuenta. Si no, no.',
      body: [
        'Un cliente activo es una persona vinculada a tu cuenta de coach que en el mes registró al menos un entrenamiento o al menos un hábito. Con una sola vez alcanza para contar; con ninguna, no cuenta.',
        'Los clientes que tenés cargados pero que ese mes no abrieron la app no se cobran. No hay que darlos de baja ni avisar: la cuenta se hace sola con lo que pasó.',
      ],
    },

    billing: {
      eyebrow: 'Cómo se factura',
      title: 'Mensual, en dólares, a mes vencido',
      items: [
        { title: 'Mensual', body: 'Un cargo por mes calendario, con tus clientes activos de ese mes.' },
        { title: 'En USD', body: `Siempre en dólares: ${usdEs(PRICE)} por cliente desde el ${FIRST_PAID}.º, el mismo número para todos.` },
        { title: 'A mes vencido', body: 'Se cuenta cuando el mes terminó, con los clientes que de verdad entrenaron. Nunca por adelantado ni por estimación.' },
        { title: 'Sin tarjeta para empezar', body: `Con hasta ${FREE} clientes no hay nada que pagar ni tarjeta que cargar. El medio de pago lo conversamos cuando quieras sumar más. Hoy la factura la mandamos nosotros, a fin de mes.` },
        { title: 'Tu cupo de clientes', body: `Tu cuenta arranca con lugar para ${FREE} clientes. Para sumar más, escribinos: acordamos el pago y te ampliamos el cupo. Lo ves en tu panel, como «X de Y clientes».` },
      ],
    },

    comparison: {
      eyebrow: 'Comparado con una tarifa fija',
      title: 'Pagás por lo que usás, no una tarifa fija',
      body: [
        `Otras plataformas para coaches cobran una tarifa fija desde unos ${usdEs(MARKET_FIXED_FEE_USD)} por mes, tengas 3 clientes o 30.`,
        `Con Corvo, con ${FREE} clientes activos o menos no pagás nada; hasta ${LAST_CHEAPER} pagás menos que esa tarifa; con ${TIE} pagás lo mismo (${usdEs(MARKET_FIXED_FEE_USD)}); con más, pagás más en total, pero cada cliente nuevo te cuesta ${usdEs(PRICE)}. Si un mes tenés menos clientes, pagás menos ese mes. Sin planes ni funciones recortadas.`,
      ],
    },

    faq: {
      eyebrow: 'Preguntas frecuentes',
      title: 'Lo que nos preguntan antes de empezar',
      items: [
        {
          question: '¿Qué pasa si un cliente deja de entrenar?',
          answer:
            'Si en un mes no registra ni un entrenamiento ni un hábito, ese mes no cuenta y no lo pagás. Puede seguir vinculado a tu cuenta, con su historial intacto, por si vuelve.',
        },
        {
          question: '¿Cómo pruebo Corvo antes de pagar?',
          answer: `Con tus primeros ${FREE} clientes, que son gratis y sin plazo. Los invitás, trabajás con ellos como con cualquier cliente y, si te sirve, nos escribís para ampliar el cupo y sumar al resto.`,
        },
        {
          question: `¿Y si bajo de ${FREE} clientes?`,
          answer: `No pagás nada. Con ${FREE} clientes activos o menos el mes sale ${usdEs(0)}, y no hay mínimo mensual. Con ${FIRST_PAID} son ${usdEs(coachMonthlyPriceUsd(FIRST_PAID))}; con 10, ${usdEs(coachMonthlyPriceUsd(10))}.`,
        },
        {
          question: '¿En qué moneda se paga y recibo factura?',
          answer:
            'En dólares, con una factura por mes, a mes vencido, con el detalle de tus clientes activos. El medio de pago lo acordamos en la demo.',
        },
        {
          question: '¿Mis clientes pagan algo?',
          answer:
            'No. Tus clientes usan Corvo con Premium incluido, en iPhone, Android y en el reloj, mientras estén vinculados a tu cuenta de coach. Lo que pagás vos es lo único que se cobra.',
        },
        {
          question: `¿Y si tengo más de ${PRICING_CALCULATOR_MAX_CLIENTS} clientes?`,
          answer: `La regla es la misma: los primeros ${FREE} gratis y ${usdEs(PRICE)} por cada uno de los demás. ${PRICING_CALCULATOR_MAX_CLIENTS} clientes son ${usdEs(coachPricingBreakdown(PRICING_CALCULATOR_MAX_CLIENTS).totalUsd)}; 150 son ${usdEs(coachPricingBreakdown(150).totalUsd)}. La calculadora llega a ${PRICING_CALCULATOR_MAX_CLIENTS} por comodidad; el cupo de tu cuenta lo ampliamos a lo que necesites.`,
        },
      ],
    },

    ctaTitle: 'Contanos cuántos clientes tenés',
    ctaBody: `Te mostramos el panel y armamos juntos la puesta en marcha. Tus primeros ${FREE} clientes son gratis: sin tarjeta, sin compromiso.`,
    ctaPrimaryLabel: 'Hablemos',
    ctaPrimaryHref: '/gc-fitness/coaches/#contacto',
    ctaSecondaryLabel: 'Guías para coaches',
    ctaSecondaryHref: '/gc-fitness/blog/?audiencia=coaches',
  },

  en: {
    title: `Corvo pricing for coaches — ${usdEn(PRICE)} per client, first ${FREE} free`,
    description: `Corvo for coaches costs ${usdEn(PRICE)} per active client per month, and your first ${FREE} clients are free, with no time limit. No fixed fee, no setup fee, and your clients pay nothing. Work out yours.`,
    eyebrow: 'Pricing for coaches',
    heroTitle: `${usdEn(PRICE)} per active client per month. The first ${FREE} are free.`,
    heroLead: `That is the whole price. Your first ${FREE} clients are never charged: it is how you try Corvo with real people, with no time limit. No fixed fee, no setup fee and no plans with features cut out: from the ${FIRST_PAID_EN} client on, you pay for the ones who trained with you that month, and nothing else.`,
    heroFacts: [
      `Your first ${FREE} clients, free with no time limit: that is your trial`,
      `${usdEn(PRICE)} for each active client from the ${FIRST_PAID_EN} on`,
      'Your clients pay nothing: Premium is included',
    ],
    primaryActionLabel: 'Let’s talk',
    primaryActionHref: '/gc-fitness/coaches/#contacto',
    secondaryActionLabel: 'Work out yours',
    secondaryActionHref: '#calculator',

    calculator: {
      eyebrow: 'Calculator',
      title: 'What would you pay?',
      body: 'Move the slider and we show you the month: the total, the average per client and how it adds up.',
      sliderLabel: 'Active clients in the month',
      clientsCount: '{n} clients',
      totalLabel: 'Per month',
      perMonth: 'per month',
      averageLabel: 'Average per client',
      breakdownLabel: 'How it adds up',
      freeLine: '{n} free = {total}',
      paidLine: '{n} × {price} = {total}',
      paidEmpty: `From the ${FIRST_PAID_EN} client on, each one adds ${usdEn(PRICE)}.`,
    },

    examples: {
      eyebrow: 'Examples',
      title: 'Five rosters, five bills',
      body: `The rule never changes: the first ${FREE} are not charged and each of the rest adds ${usdEn(PRICE)}. With ${FREE} clients or fewer you pay nothing.`,
      columns: ['Active clients', 'Per month', 'Average per client'],
      rows: exampleRows('en', (n) => `${n} clients`),
    },

    included: {
      eyebrow: 'What’s included',
      title: 'Everything. There is no higher plan.',
      body: `With your ${FREE} free clients or with 60 you get exactly the same Corvo. The price moves with your clients, not with the features.`,
      items: [
        { title: 'Web dashboard', body: 'Your clients, routines, habits and nutrition plans, from your computer.' },
        { title: 'Coach app', body: 'Coach mode on iPhone and Android: your dashboard in your pocket.' },
        { title: 'Your clients’ apps', body: 'iPhone, Android, Apple Watch and Wear OS, with Premium included.' },
        { title: 'Corvo AI', body: 'The assistant that stays with your clients between sessions.' },
        { title: 'Charging your clients', body: 'Collect for your services from the app, with no extra tool.' },
        { title: 'Challenges', body: 'Between your clients, with a leaderboard.' },
        { title: 'Nutrition', body: 'Meal plans with a check per meal and adherence.' },
        { title: 'Habits', body: 'With streaks and reminders, next to the training.' },
      ],
    },

    activeClient: {
      eyebrow: 'What counts as an active client',
      title: 'They trained or checked a habit this month: they count. Otherwise, they don’t.',
      body: [
        'An active client is a person linked to your coach account who logged at least one workout or at least one habit during the month. Once is enough to count; zero times does not count.',
        'Clients you have on your roster who did not open the app that month are not charged. Nothing to deactivate, nobody to notify: the bill is computed from what actually happened.',
      ],
    },

    billing: {
      eyebrow: 'How billing works',
      title: 'Monthly, in US dollars, in arrears',
      items: [
        { title: 'Monthly', body: 'One charge per calendar month, for your active clients that month.' },
        { title: 'In USD', body: `Always in dollars: ${usdEn(PRICE)} per client from the ${FIRST_PAID_EN} on, the same number for everyone.` },
        { title: 'In arrears', body: 'Counted once the month is over, with the clients who actually trained. Never up front, never estimated.' },
        { title: 'No card to start', body: `With up to ${FREE} clients there is nothing to pay and no card to enter. We agree on the payment method when you want to add more. Today we send the invoice ourselves at the end of the month.` },
        { title: 'Your client cap', body: `Your account starts with room for ${FREE} clients. To add more, write to us: we agree on payment and raise your cap. You see it on your dashboard, as “X of Y clients”.` },
      ],
    },

    comparison: {
      eyebrow: 'Compared with a flat fee',
      title: 'You pay for what you use, not a flat fee',
      body: [
        `Other coaching platforms charge a flat fee from around ${usdEn(MARKET_FIXED_FEE_USD)} per month, whether you have 3 clients or 30.`,
        `With Corvo, ${FREE} active clients or fewer costs nothing; up to ${LAST_CHEAPER} costs you less than that flat fee; ${TIE} costs the same (${usdEn(MARKET_FIXED_FEE_USD)}); more than that costs more in total, but each new client costs you ${usdEn(PRICE)}. A slower month is a cheaper month. No plans, no features cut out.`,
      ],
    },

    faq: {
      eyebrow: 'FAQ',
      title: 'What coaches ask before starting',
      items: [
        {
          question: 'What happens if a client stops training?',
          answer:
            'If they log neither a workout nor a habit in a month, that month they don’t count and you don’t pay for them. They can stay linked to your account, history intact, in case they come back.',
        },
        {
          question: 'How do I try Corvo before paying?',
          answer: `With your first ${FREE} clients, which are free with no time limit. Invite them, work with them like any other client and, if it works for you, write to us to raise your cap and bring in the rest.`,
        },
        {
          question: `What if I drop below ${FREE} clients?`,
          answer: `You pay nothing. With ${FREE} active clients or fewer the month costs ${usdEn(0)}, and there is no monthly minimum. ${FIRST_PAID} clients is ${usdEn(coachMonthlyPriceUsd(FIRST_PAID))}; 10 is ${usdEn(coachMonthlyPriceUsd(10))}.`,
        },
        {
          question: 'What currency do I pay in, and do I get an invoice?',
          answer:
            'US dollars, with one invoice per month, in arrears, itemizing your active clients. The payment method is agreed on the demo call.',
        },
        {
          question: 'Do my clients pay anything?',
          answer:
            'No. Your clients use Corvo with Premium included, on iPhone, Android and the watch, for as long as they are linked to your coach account. What you pay is the only charge.',
        },
        {
          question: `What if I have more than ${PRICING_CALCULATOR_MAX_CLIENTS} clients?`,
          answer: `Same rule: the first ${FREE} free and ${usdEn(PRICE)} for each of the rest. ${PRICING_CALCULATOR_MAX_CLIENTS} clients is ${usdEn(coachPricingBreakdown(PRICING_CALCULATOR_MAX_CLIENTS).totalUsd)}; 150 is ${usdEn(coachPricingBreakdown(150).totalUsd)}. The calculator stops at ${PRICING_CALCULATOR_MAX_CLIENTS} for convenience; we raise your account’s cap to whatever you need.`,
        },
      ],
    },

    ctaTitle: 'Tell us how many clients you have',
    ctaBody: `We show you the dashboard and plan the rollout together. Your first ${FREE} clients are free: no card, no commitment.`,
    ctaPrimaryLabel: 'Let’s talk',
    ctaPrimaryHref: '/gc-fitness/coaches/#contacto',
    ctaSecondaryLabel: 'Guides for coaches',
    ctaSecondaryHref: '/en/gc-fitness/blog/?audience=coaches',
  },
};

export function getGCFitnessPricingPage(lang: Lang): GCFitnessPricingPageData {
  return pages[lang];
}
