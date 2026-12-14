// coach-pricing.ts — regla de precios de Corvo para coaches (golden-crow-website #583,
// épica #580). La reutilizan el CRM de coaches (#584) y la facturación (#586).
//
// GEMELO de `pocket-genes/src/utils/coachPricing.ts`: misma API, mismos vectores
// (`pocket-genes/src/data/coach-pricing-vectors.json`, que leen los tests de los DOS
// lados). Un cambio acá va al otro archivo en el mismo commit.
//
// Decisión del dueño (2026-12-13, reemplaza la de 2026-12-11): USD por mes, por
// cliente activo — los primeros 3 clientes son GRATIS (una prueba sin límite de
// tiempo) y cada cliente activo desde el 4.º cuesta USD 1. Sin cargo fijo ni de
// alta; los clientes no pagan nada. 3 clientes = USD 0; 10 = USD 7; 25 = USD 22.
//
// Los 3 gratis son también el cupo inicial de cada coach (`coach_plans`, #650):
// sin plan cargado, un coach puede tener hasta 3 clientes.
//
// «Cliente activo» = vinculado al coach y con al menos un entreno o un hábito
// registrado en el mes. Contarlos es trabajo del CRM; acá sólo se tarifa el número.

export const FREE_CLIENTS_PER_COACH = 3;
export const COACH_PRICE_PER_CLIENT_USD = 1;

export interface CoachPricingBreakdown {
  /** Clientes que entran en los gratis (0 a FREE_CLIENTS_PER_COACH). */
  freeClients: number;
  /** Clientes que se cobran (desde el 4.º). */
  paidClients: number;
  paidUsd: number;
  totalUsd: number;
  /** Promedio por cliente, redondeado a centavos. 0 sin clientes. */
  averagePerClientUsd: number;
}

function normalizeClients(clients: number): number {
  if (!Number.isFinite(clients) || clients <= 0) return 0;
  return Math.floor(clients);
}

/** Importe mensual en USD para `clients` clientes activos: `max(n − 3, 0) × 1`. */
export function coachMonthlyPriceUsd(clients: number): number {
  const n = normalizeClients(clients);
  return Math.max(n - FREE_CLIENTS_PER_COACH, 0) * COACH_PRICE_PER_CLIENT_USD;
}

/** El mismo importe, abierto en gratis y pagos, para la calculadora y la tabla de ejemplos. */
export function coachPricingBreakdown(clients: number): CoachPricingBreakdown {
  const n = normalizeClients(clients);
  const freeClients = Math.min(n, FREE_CLIENTS_PER_COACH);
  const paidClients = Math.max(n - FREE_CLIENTS_PER_COACH, 0);
  const paidUsd = paidClients * COACH_PRICE_PER_CLIENT_USD;
  const totalUsd = paidUsd;
  const averagePerClientUsd = n === 0 ? 0 : Math.round((totalUsd / n) * 100) / 100;
  return { freeClients, paidClients, paidUsd, totalUsd, averagePerClientUsd };
}

/**
 * Comparación con una tarifa fija (otras plataformas cobran ~USD 25 por mes, sin
 * importar cuántos clientes). `lastCheaperClients` es la mayor cantidad de clientes
 * con la que Corvo sale MENOS que la tarifa fija; `tieClients` es la cantidad con la
 * que sale lo mismo, o null si ningún entero empata.
 */
export function coachPricingBreakEven(fixedUsd: number): { lastCheaperClients: number; tieClients: number | null } {
  let lastCheaperClients = 0;
  let tieClients: number | null = null;
  // La función es creciente: alcanza con recorrer hasta pasar la tarifa fija.
  for (let n = 1; coachMonthlyPriceUsd(n) <= fixedUsd; n += 1) {
    const price = coachMonthlyPriceUsd(n);
    if (price < fixedUsd) lastCheaperClients = n;
    if (price === fixedUsd) tieClients = n;
  }
  return { lastCheaperClients, tieClients };
}
