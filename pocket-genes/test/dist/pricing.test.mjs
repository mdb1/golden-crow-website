// #583 — la página de precios para coaches, en los dos idiomas, tal como la sirve dist/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, resolvesInDist } from '../support/dist.mjs';

const pricingPages = [
  { page: 'gc-fitness/precios/index.html', twin: '/en/gc-fitness/pricing/', contact: '/gc-fitness/coaches/#contacto' },
  { page: 'en/gc-fitness/pricing/index.html', twin: '/gc-fitness/precios/', contact: '/en/gc-fitness/coaches/#contacto' },
];

test('pricing pages exist in both locales and state the rule', () => {
  for (const { page } of pricingPages) {
    assert.ok(resolvesInDist(`/${page}`), `${page} is missing from dist`);
    const { html, root } = loadPage(page);
    const h1 = root.querySelector('h1')?.text ?? '';
    assert.match(h1, /USD 1\b/, `${page} h1 must carry the USD 1 rule`);
    assert.match(h1, /\b3\b/, `${page} h1 must carry the 3 free clients`);
    assert.match(html, /USD 7\b/, `${page} must show the 10-client example (10 − 3 free = USD 7)`);
  }
});

test('pricing pages carry FAQPage JSON-LD with the questions rendered on the page', () => {
  for (const { page } of pricingPages) {
    const { root } = loadPage(page);
    const scripts = root.querySelectorAll('script[type="application/ld+json"]');
    const faq = scripts.map((s) => JSON.parse(s.text)).find((d) => d['@type'] === 'FAQPage');
    assert.ok(faq, `${page} has no FAQPage JSON-LD`);
    assert.ok(faq.mainEntity.length >= 5, `${page} FAQ should have at least 5 questions`);
    const summaries = root.querySelectorAll('details summary').map((s) => s.text.trim());
    for (const q of faq.mainEntity) {
      assert.equal(q['@type'], 'Question');
      assert.ok(summaries.includes(q.name), `${page}: JSON-LD question «${q.name}» is not on the page`);
      assert.ok(q.acceptedAnswer?.text?.trim(), `${page}: empty answer for «${q.name}»`);
    }
  }
});

test('pricing pages: canonical, hreflang twin, OG tags and CTA to the coaches contact anchor', () => {
  for (const { page, twin, contact } of pricingPages) {
    const { root } = loadPage(page);
    const self = `/${page.replace(/index\.html$/, '')}`;
    assert.equal(root.querySelector('link[rel="canonical"]')?.getAttribute('href'), `https://goldencrowvs.com${self}`);
    const hreflangs = Object.fromEntries(
      root.querySelectorAll('link[rel="alternate"][hreflang]').map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]),
    );
    const twinLang = twin.startsWith('/en/') ? 'en' : 'es';
    assert.equal(hreflangs[twinLang], `https://goldencrowvs.com${twin}`, `${page} hreflang must point at the other-locale slug`);
    assert.ok(resolvesInDist(twin), `${twin} must exist in dist`);
    assert.equal(root.querySelector('meta[property="og:image"]')?.getAttribute('content'), 'https://goldencrowvs.com/gc-fitness/og-image.png');
    assert.ok(root.querySelector('meta[property="og:description"]'), `${page} needs og:description`);
    const hrefs = root.querySelectorAll('a').map((a) => a.getAttribute('href'));
    assert.ok(hrefs.includes(contact), `${page} must link «Hablemos» to ${contact}`);
    assert.ok(hrefs.some((h) => h?.includes('/gc-fitness/blog/?')), `${page} must link to the coaches blog`);
  }
});

test('coaches landing has the contact anchor and links to the pricing page; the product page too', () => {
  const cases = [
    { page: 'gc-fitness/coaches/index.html', pricing: '/gc-fitness/precios' },
    { page: 'en/gc-fitness/coaches/index.html', pricing: '/en/gc-fitness/pricing' },
  ];
  for (const { page, pricing } of cases) {
    const { root } = loadPage(page);
    assert.ok(root.querySelector('#contacto'), `${page} needs id="contacto" on the contact CTA`);
    const hrefs = root.querySelectorAll('a').map((a) => a.getAttribute('href'));
    assert.ok(hrefs.includes(pricing), `${page} must link to ${pricing}`);
    assert.ok(resolvesInDist(pricing));
  }
  for (const { page, pricing } of [
    { page: 'gc-fitness/index.html', pricing: '/gc-fitness/precios' },
    { page: 'en/gc-fitness/index.html', pricing: '/en/gc-fitness/pricing' },
  ]) {
    const { root } = loadPage(page);
    const hrefs = root.querySelectorAll('a').map((a) => a.getAttribute('href'));
    assert.ok(hrefs.includes(pricing), `${page} must link to ${pricing}`);
  }
});

// #585 — el formulario «Quiero Corvo para mis clientes» en precios y en la landing de
// coaches, los dos idiomas: apunta al backoffice, trae el honeypot oculto, no carga JS
// de terceros.
test('coach lead form is on the pricing pages and the coaches landing, in both locales', () => {
  const cases = [
    { page: 'gc-fitness/precios/index.html', id: 'quiero-corvo', lang: 'es' },
    { page: 'en/gc-fitness/pricing/index.html', id: 'get-corvo', lang: 'en' },
    { page: 'gc-fitness/coaches/index.html', id: 'quiero-corvo', lang: 'es' },
    { page: 'en/gc-fitness/coaches/index.html', id: 'get-corvo', lang: 'en' },
  ];
  for (const { page, id, lang } of cases) {
    const { root } = loadPage(page);
    assert.ok(root.querySelector(`#${id}`), `${page} needs the form section #${id}`);
    const forms = root.querySelectorAll('form[data-coach-lead-form]');
    assert.equal(forms.length, 1, `${page} must render the lead form exactly once`);
    const form = forms[0];
    assert.equal(form.getAttribute('data-endpoint'), 'https://fit.goldencrowvs.com/api/gc-fitness/public/coach-lead');
    assert.equal(form.getAttribute('data-lang'), lang);
    for (const name of ['name', 'instagram', 'whatsapp', 'email', 'clientsEstimate', 'city', 'message']) {
      assert.ok(form.querySelector(`[name="${name}"]`), `${page}: field ${name} is missing`);
    }
    const honeypot = form.querySelector('[name="website"]');
    assert.ok(honeypot, `${page}: honeypot is missing`);
    assert.equal(honeypot.getAttribute('tabindex'), '-1', `${page}: honeypot must be out of the tab order`);
    assert.equal(honeypot.parentNode.getAttribute('aria-hidden'), 'true', `${page}: honeypot must be hidden from AT`);
    assert.ok(form.querySelector('[role="status"][aria-live]'), `${page}: inline status region is missing`);
    const external = root.querySelectorAll('script[src]').map((s) => s.getAttribute('src')).filter((src) => /^https?:\/\//.test(src ?? ''));
    assert.deepEqual(external, [], `${page} must not load third-party scripts`);
  }
});
