// coach-pricing.ts — regla de precios de Corvo para coaches (golden-crow-website #583,
// épica #580). La reutilizan el CRM de coaches (#584) y la facturación (#586).
//
// GEMELO de `pocket-genes/src/utils/coachPricing.ts`: misma API, mismos vectores
// (`pocket-genes/src/data/coach-pricing-vectors.json`, que leen los tests de los DOS
// lados). Un cambio acá va al otro archivo en el mismo commit.
//
// Decisión del dueño (2026-12-11): USD por mes, por cliente activo, en tramos
// MARGINALES — USD 2 por cada uno de los primeros 10 clientes y USD 1 por cada
// cliente desde el 11. Sin cargo fijo ni de alta; los clientes no pagan nada.
// 10 clientes = USD 20; 11 = USD 21; 25 = USD 35.
//
// «Cliente activo» = vinculado al coach y con al menos un entreno o un hábito
// registrado en el mes. Contarlos es trabajo del CRM; acá sólo se tarifa el número.

export const COACH_PRICE_TIER1_USD = 2;
export const COACH_PRICE_TIER2_USD = 1;
export const COACH_PRICE_TIER1_LIMIT = 10;

export interface CoachPricingBreakdown {
  tier1Clients: number;
  tier1Usd: number;
  tier2Clients: number;
  tier2Usd: number;
  totalUsd: number;
  /** Promedio por cliente, redondeado a centavos. 0 sin clientes. */
  averagePerClientUsd: number;
}

function normalizeClients(clients: number): number {
  if (!Number.isFinite(clients) || clients <= 0) return 0;
  return Math.floor(clients);
}

/** Importe mensual en USD para `clients` clientes activos. */
export function coachMonthlyPriceUsd(clients: number): number {
  const n = normalizeClients(clients);
  return (
    COACH_PRICE_TIER1_USD * Math.min(n, COACH_PRICE_TIER1_LIMIT) +
    COACH_PRICE_TIER2_USD * Math.max(n - COACH_PRICE_TIER1_LIMIT, 0)
  );
}

/** El mismo importe, abierto por tramo, para la calculadora y la tabla de ejemplos. */
export function coachPricingBreakdown(clients: number): CoachPricingBreakdown {
  const n = normalizeClients(clients);
  const tier1Clients = Math.min(n, COACH_PRICE_TIER1_LIMIT);
  const tier2Clients = Math.max(n - COACH_PRICE_TIER1_LIMIT, 0);
  const tier1Usd = tier1Clients * COACH_PRICE_TIER1_USD;
  const tier2Usd = tier2Clients * COACH_PRICE_TIER2_USD;
  const totalUsd = tier1Usd + tier2Usd;
  const averagePerClientUsd = n === 0 ? 0 : Math.round((totalUsd / n) * 100) / 100;
  return { tier1Clients, tier1Usd, tier2Clients, tier2Usd, totalUsd, averagePerClientUsd };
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
