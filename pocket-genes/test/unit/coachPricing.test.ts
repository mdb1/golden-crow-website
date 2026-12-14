// Vectores gemelos de la regla de precios para coaches (#583). El backoffice corre
// EL MISMO json (`src/data/coach-pricing-vectors.json`) contra su copia de la regla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vectors from '../../src/data/coach-pricing-vectors.json' with { type: 'json' };
import {
  COACH_PRICE_PER_CLIENT_USD,
  FREE_CLIENTS_PER_COACH,
  coachMonthlyPriceUsd,
  coachPricingBreakEven,
  coachPricingBreakdown,
} from '../../src/utils/coachPricing.ts';

test('coach pricing: the constants match the shared vector file', () => {
  assert.equal(FREE_CLIENTS_PER_COACH, vectors.freeClients);
  assert.equal(COACH_PRICE_PER_CLIENT_USD, vectors.pricePerClientUsd);
});

test('coachMonthlyPriceUsd: every shared vector', () => {
  assert.equal(vectors.monthlyPrice.length, 11, 'the backoffice twin asserts the same size');
  for (const { clients, usd } of vectors.monthlyPrice) {
    assert.equal(coachMonthlyPriceUsd(clients), usd, `${clients} clients`);
  }
});

test('coachPricingBreakdown: every shared vector, and it agrees with the total', () => {
  for (const { clients, ...expected } of vectors.breakdown) {
    assert.deepEqual(coachPricingBreakdown(clients), expected, `${clients} clients`);
    assert.equal(coachPricingBreakdown(clients).totalUsd, coachMonthlyPriceUsd(clients));
  }
});

test('coachPricingBreakEven: the comparison copy is computed, not typed', () => {
  for (const { fixedUsd, lastCheaperClients, tieClients } of vectors.breakEven) {
    assert.deepEqual(coachPricingBreakEven(fixedUsd), { lastCheaperClients, tieClients }, `USD ${fixedUsd}`);
  }
  assert.deepEqual(coachPricingBreakEven(20.5), { lastCheaperClients: 23, tieClients: null });
});

test('coach pricing: garbage in, zero out', () => {
  assert.equal(coachMonthlyPriceUsd(-3), 0);
  assert.equal(coachMonthlyPriceUsd(Number.NaN), 0);
  assert.equal(coachMonthlyPriceUsd(4.9), 1, 'fractions of a client round down');
  assert.equal(coachMonthlyPriceUsd(3), 0, 'the first 3 clients are free');
  assert.deepEqual(coachPricingBreakdown(-1), coachPricingBreakdown(0));
});
