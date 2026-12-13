// #585 — el formulario «Quiero Corvo para mis clientes»: la parte pura que comparten el
// build y el <script> del navegador, y el copy es/en.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CORVO_BACKOFFICE_URL,
  buildCoachLeadPayload,
  coachLeadEndpoint,
  coachLeadOutcome,
  coachLeadProblem,
} from '../../src/utils/coachLeadForm.ts';
import { getCoachLeadFormCopy } from '../../src/data/gcFitnessCoachLeadForm.ts';

test('endpoint: production backoffice by default, overridable, no double slash', () => {
  assert.equal(CORVO_BACKOFFICE_URL, 'https://fit.goldencrowvs.com');
  assert.equal(coachLeadEndpoint(undefined), 'https://fit.goldencrowvs.com/api/gc-fitness/public/coach-lead');
  assert.equal(coachLeadEndpoint('  '), 'https://fit.goldencrowvs.com/api/gc-fitness/public/coach-lead');
  assert.equal(coachLeadEndpoint('http://localhost:3001/'), 'http://localhost:3001/api/gc-fitness/public/coach-lead');
});

test('payload: trims, parses the client count, keeps the honeypot and the locale', () => {
  const p = buildCoachLeadPayload(
    { name: '  Laura ', instagram: ' @laura ', whatsapp: '', email: undefined, clientsEstimate: '14', city: ' Rosario ', message: ' hola ', website: '' },
    'en',
  );
  assert.deepEqual(p, {
    name: 'Laura',
    instagram: '@laura',
    whatsapp: '',
    email: '',
    clientsEstimate: 14,
    city: 'Rosario',
    message: 'hola',
    locale: 'en',
    website: '',
  });
  assert.equal(buildCoachLeadPayload({ clientsEstimate: '' }, 'es').clientsEstimate, null);
  assert.equal(buildCoachLeadPayload({ clientsEstimate: '-2' }, 'es').clientsEstimate, null);
  assert.equal(buildCoachLeadPayload({ clientsEstimate: '2.5' }, 'es').clientsEstimate, null);
  assert.equal(buildCoachLeadPayload({ website: 'spam' }, 'es').website, 'spam');
});

test('problem: name first, then at least one contact channel', () => {
  const base = buildCoachLeadPayload({}, 'es');
  assert.equal(coachLeadProblem(base), 'name');
  assert.equal(coachLeadProblem({ ...base, name: 'X' }), 'contact');
  for (const k of ['instagram', 'whatsapp', 'email'] as const) {
    assert.equal(coachLeadProblem({ ...base, name: 'X', [k]: 'algo' }), null, `${k} alone is enough`);
  }
});

test('outcome: HTTP status → message', () => {
  assert.equal(coachLeadOutcome(200), 'success');
  assert.equal(coachLeadOutcome(400), 'invalid');
  assert.equal(coachLeadOutcome(413), 'invalid');
  assert.equal(coachLeadOutcome(429), 'rateLimited');
  assert.equal(coachLeadOutcome(403), 'error');
  assert.equal(coachLeadOutcome(500), 'error');
  assert.equal(coachLeadOutcome(null), 'error');
});

function keys(tree: unknown, prefix = ''): string[] {
  if (!tree || typeof tree !== 'object') return [prefix];
  return Object.entries(tree).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

test('copy: es and en have the same keys, none empty, and different anchors', () => {
  const es = getCoachLeadFormCopy('es');
  const en = getCoachLeadFormCopy('en');
  assert.deepEqual(keys(en).sort(), keys(es).sort());
  for (const copy of [es, en]) {
    for (const k of keys(copy)) {
      const value = k.split('.').reduce<unknown>((o, part) => (o as Record<string, unknown>)[part], copy);
      assert.ok(typeof value === 'string' && value.trim().length > 0, `empty copy at ${k}`);
    }
  }
  assert.equal(es.id, 'quiero-corvo');
  assert.equal(en.id, 'get-corvo');
  // Glosario de Corvo: «cliente», nunca «alumno».
  assert.doesNotMatch(JSON.stringify(es), /alumn/i);
});
