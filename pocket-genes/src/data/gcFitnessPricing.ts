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
import type { Lang } from '../i18n/ui';
import {
  COACH_PRICE_TIER1_LIMIT,
  COACH_PRICE_TIER1_USD,
  COACH_PRICE_TIER2_USD,
  coachPricingBreakEven,
  coachPricingBreakdown,
} from '../utils/coachPricing';
import { formatUsd } from '../utils/formatUsd';

/** Tarifa fija mensual de referencia de otras plataformas para coaches (ver research de #583). */
export const MARKET_FIXED_FEE_USD = 25;

/** Cantidades de clientes de la tabla «Ejemplos». */
export const PRICING_EXAMPLE_CLIENTS = [5, 10, 15, 25, 50] as const;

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
    /** `{n}` clientes, `{price}` precio unitario, `{total}` subtotal. */
    tier1Line: string;
    tier2Line: string;
    tier2Empty: string;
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

const T1 = COACH_PRICE_TIER1_USD;
const T2 = COACH_PRICE_TIER2_USD;
const LIMIT = COACH_PRICE_TIER1_LIMIT;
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
/** 11 → «11th», 21 → «21st»: el tramo arranca «desde el cliente N+1» y N podría cambiar. */
function ordinalEn(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th';
  return `${n}${suffix}`;
}
const NEXT_EN = ordinalEn(LIMIT + 1);

const pages: Record<Lang, GCFitnessPricingPageData> = {
  es: {
    title: 'Precios de Corvo para coaches — USD 2 por cliente por mes',
    description: `Corvo para coaches cuesta ${usdEs(T1)} por cliente activo por mes hasta ${LIMIT} clientes y ${usdEs(T2)} por cada cliente desde el ${LIMIT + 1}. Sin cargo fijo, sin alta, y tus clientes no pagan nada. Calculá lo tuyo.`,
    eyebrow: 'Precios para coaches',
    heroTitle: `${usdEs(T1)} por cliente por mes. Desde el cliente ${LIMIT + 1}, ${usdEs(T2)}.`,
    heroLead:
      'Eso es todo el precio. No hay cargo fijo, no hay costo de alta y no hay planes con funciones recortadas: pagás por los clientes que entrenaron con vos ese mes, y nada más.',
    heroFacts: [
      `${usdEs(T1)} por cada uno de tus primeros ${LIMIT} clientes activos`,
      `${usdEs(T2)} por cada cliente activo desde el ${LIMIT + 1}`,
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
      tier1Line: '{n} × {price} = {total}',
      tier2Line: '{n} × {price} = {total}',
      tier2Empty: `Desde el cliente ${LIMIT + 1}, cada uno suma ${usdEs(T2)}.`,
    },

    examples: {
      eyebrow: 'Ejemplos',
      title: 'Cinco carteras, cinco cuentas',
      body: `La regla es la misma siempre: ${usdEs(T1)} por los primeros ${LIMIT}, ${usdEs(T2)} por cada uno de los demás. Cuanto más crecés, más baja el promedio.`,
      columns: ['Clientes activos', 'Por mes', 'Promedio por cliente'],
      rows: exampleRows('es', (n) => `${n} clientes`),
    },

    included: {
      eyebrow: 'Qué incluye',
      title: 'Todo. No hay un plan de arriba.',
      body: 'Con 3 clientes o con 60 tenés exactamente el mismo Corvo. El precio cambia con tus clientes, no con las funciones.',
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
        { title: 'En USD', body: `Siempre en dólares: ${usdEs(T1)} y ${usdEs(T2)}, los mismos números para todos.` },
        { title: 'A mes vencido', body: 'Se cuenta cuando el mes terminó, con los clientes que de verdad entrenaron. Nunca por adelantado ni por estimación.' },
        { title: 'Sin tarjeta para empezar', body: 'La puesta en marcha, el primer mes y el medio de pago los conversamos en la demo. Hoy la factura la mandamos nosotros, a fin de mes.' },
      ],
    },

    comparison: {
      eyebrow: 'Comparado con una tarifa fija',
      title: 'Pagás por lo que usás, nunca por un cupo',
      body: [
        `Otras plataformas para coaches cobran una tarifa fija desde unos ${usdEs(MARKET_FIXED_FEE_USD)} por mes, tengas 3 clientes o 30.`,
        `Con Corvo, hasta ${LAST_CHEAPER} clientes activos pagás menos que eso; con ${TIE} pagás lo mismo (${usdEs(MARKET_FIXED_FEE_USD)}); con más, pagás más en total, pero cada cliente nuevo te cuesta ${usdEs(T2)}. Si un mes tenés menos clientes, pagás menos ese mes. Sin cupos, sin planes y sin cambiar de plan.`,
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
          question: `¿Y si bajo de ${LIMIT} clientes?`,
          answer: `Pagás ${usdEs(T1)} por cada uno de los que quedan. Con 4 clientes son ${usdEs(T1 * 4)}; con 1, ${usdEs(T1)}; con 0, nada. No hay mínimo mensual.`,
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
          answer: `La regla es la misma: ${usdEs(T1)} por los primeros ${LIMIT} y ${usdEs(T2)} por cada uno de los demás. ${PRICING_CALCULATOR_MAX_CLIENTS} clientes son ${usdEs(coachPricingBreakdown(PRICING_CALCULATOR_MAX_CLIENTS).totalUsd)}; 150 son ${usdEs(coachPricingBreakdown(150).totalUsd)}. La calculadora llega a ${PRICING_CALCULATOR_MAX_CLIENTS} por comodidad, no porque haya un tope.`,
        },
      ],
    },

    ctaTitle: 'Contanos cuántos clientes tenés',
    ctaBody:
      'Te mostramos el panel, armamos juntos la puesta en marcha y acordamos el primer mes. Sin tarjeta, sin compromiso.',
    ctaPrimaryLabel: 'Hablemos',
    ctaPrimaryHref: '/gc-fitness/coaches/#contacto',
    ctaSecondaryLabel: 'Guías para coaches',
    ctaSecondaryHref: '/gc-fitness/blog/?audiencia=coaches',
  },

  en: {
    title: 'Corvo pricing for coaches — USD 2 per client per month',
    description: `Corvo for coaches costs ${usdEn(T1)} per active client per month for your first ${LIMIT} clients and ${usdEn(T2)} per client from the ${NEXT_EN} on. No fixed fee, no setup fee, and your clients pay nothing. Work out yours.`,
    eyebrow: 'Pricing for coaches',
    heroTitle: `${usdEn(T1)} per client per month. From the ${NEXT_EN} client on, ${usdEn(T2)}.`,
    heroLead:
      'That is the whole price. No fixed fee, no setup fee and no plans with features cut out: you pay for the clients who trained with you that month, and nothing else.',
    heroFacts: [
      `${usdEn(T1)} for each of your first ${LIMIT} active clients`,
      `${usdEn(T2)} for each active client from the ${NEXT_EN} on`,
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
      tier1Line: '{n} × {price} = {total}',
      tier2Line: '{n} × {price} = {total}',
      tier2Empty: `From the ${NEXT_EN} client on, each one adds ${usdEn(T2)}.`,
    },

    examples: {
      eyebrow: 'Examples',
      title: 'Five rosters, five bills',
      body: `The rule never changes: ${usdEn(T1)} for the first ${LIMIT}, ${usdEn(T2)} for each of the rest. The more you grow, the lower the average.`,
      columns: ['Active clients', 'Per month', 'Average per client'],
      rows: exampleRows('en', (n) => `${n} clients`),
    },

    included: {
      eyebrow: 'What’s included',
      title: 'Everything. There is no higher plan.',
      body: 'With 3 clients or with 60 you get exactly the same Corvo. The price moves with your clients, not with the features.',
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
        { title: 'In USD', body: `Always in dollars: ${usdEn(T1)} and ${usdEn(T2)}, the same numbers for everyone.` },
        { title: 'In arrears', body: 'Counted once the month is over, with the clients who actually trained. Never up front, never estimated.' },
        { title: 'No card to start', body: 'Rollout, the first month and the payment method are agreed on the demo call. Today we send the invoice ourselves at the end of the month.' },
      ],
    },

    comparison: {
      eyebrow: 'Compared with a flat fee',
      title: 'You pay for what you use, never for a seat count',
      body: [
        `Other coaching platforms charge a flat fee from around ${usdEn(MARKET_FIXED_FEE_USD)} per month, whether you have 3 clients or 30.`,
        `With Corvo, up to ${LAST_CHEAPER} active clients costs you less than that; ${TIE} costs the same (${usdEn(MARKET_FIXED_FEE_USD)}); more than that costs more in total, but each new client costs you ${usdEn(T2)}. A slower month is a cheaper month. No seat caps, no plans, no upgrades.`,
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
          question: `What if I drop below ${LIMIT} clients?`,
          answer: `You pay ${usdEn(T1)} for each client you have left. 4 clients is ${usdEn(T1 * 4)}; 1 is ${usdEn(T1)}; 0 is nothing. There is no monthly minimum.`,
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
          answer: `Same rule: ${usdEn(T1)} for the first ${LIMIT} and ${usdEn(T2)} for each of the rest. ${PRICING_CALCULATOR_MAX_CLIENTS} clients is ${usdEn(coachPricingBreakdown(PRICING_CALCULATOR_MAX_CLIENTS).totalUsd)}; 150 is ${usdEn(coachPricingBreakdown(150).totalUsd)}. The calculator stops at ${PRICING_CALCULATOR_MAX_CLIENTS} for convenience, not because there is a cap.`,
        },
      ],
    },

    ctaTitle: 'Tell us how many clients you have',
    ctaBody:
      'We show you the dashboard, plan the rollout together and agree on the first month. No card, no commitment.',
    ctaPrimaryLabel: 'Let’s talk',
    ctaPrimaryHref: '/gc-fitness/coaches/#contacto',
    ctaSecondaryLabel: 'Guides for coaches',
    ctaSecondaryHref: '/en/gc-fitness/blog/?audience=coaches',
  },
};

export function getGCFitnessPricingPage(lang: Lang): GCFitnessPricingPageData {
  return pages[lang];
}
