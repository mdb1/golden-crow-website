// coach-pricing.test.ts — #583. Vectores gemelos con el sitio: el json vive en
// `pocket-genes/src/data/coach-pricing-vectors.json` y lo lee TAMBIÉN
// `pocket-genes/test/unit/coachPricing.test.ts`. Se lee por ruta relativa (no por
// import) porque está fuera del rootDir del typecheck de tests.
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  COACH_PRICE_PER_CLIENT_USD,
  FREE_CLIENTS_PER_COACH,
  coachMonthlyPriceUsd,
  coachPricingBreakEven,
  coachPricingBreakdown,
} from "../coach-pricing";

interface Vectors {
  freeClients: number;
  pricePerClientUsd: number;
  monthlyPrice: Array<{ clients: number; usd: number }>;
  breakdown: Array<{
    clients: number;
    freeClients: number;
    paidClients: number;
    paidUsd: number;
    totalUsd: number;
    averagePerClientUsd: number;
  }>;
  breakEven: Array<{ fixedUsd: number; lastCheaperClients: number; tieClients: number | null }>;
}

const VECTORS_PATH = path.join(
  __dirname,
  "..", "..", "..", "..", "..",
  "pocket-genes", "src", "data", "coach-pricing-vectors.json",
);
const vectors = JSON.parse(readFileSync(VECTORS_PATH, "utf8")) as Vectors;

describe("coach pricing — shared vector with the site", () => {
  it("the constants match the shared vector file", () => {
    expect(FREE_CLIENTS_PER_COACH).toBe(vectors.freeClients);
    expect(COACH_PRICE_PER_CLIENT_USD).toBe(vectors.pricePerClientUsd);
  });

  it("the vector keeps the size the site twin asserts", () => {
    expect(vectors.monthlyPrice).toHaveLength(11);
  });

  it.each(vectors.monthlyPrice.map((c) => [c.clients, c.usd] as const))(
    "coachMonthlyPriceUsd(%i) = USD %i",
    (clients, usd) => {
      expect(coachMonthlyPriceUsd(clients)).toBe(usd);
    },
  );

  it.each(vectors.breakdown.map((c) => [c.clients, c] as const))("breakdown for %i clients", (clients, c) => {
    const { clients: _clients, ...expected } = c;
    expect(coachPricingBreakdown(clients)).toEqual(expected);
    expect(coachPricingBreakdown(clients).totalUsd).toBe(coachMonthlyPriceUsd(clients));
  });

  it.each(vectors.breakEven.map((c) => [c.fixedUsd, c] as const))("break-even against a fixed USD %i", (fixedUsd, c) => {
    expect(coachPricingBreakEven(fixedUsd)).toEqual({ lastCheaperClients: c.lastCheaperClients, tieClients: c.tieClients });
  });

  it("garbage in, zero out", () => {
    expect(coachMonthlyPriceUsd(-3)).toBe(0);
    expect(coachMonthlyPriceUsd(Number.NaN)).toBe(0);
    expect(coachMonthlyPriceUsd(4.9)).toBe(1);
    expect(coachMonthlyPriceUsd(3)).toBe(0);
    expect(coachPricingBreakdown(-1)).toEqual(coachPricingBreakdown(0));
    expect(coachPricingBreakEven(20.5)).toEqual({ lastCheaperClients: 23, tieClients: null });
  });
});
