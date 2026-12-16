// Blog de Corvo (#581) sobre el sitio construido. Pasa con cero posts (índice, RSS, sitemap y
// navegación existen igual) y es estricto con cada post que haya.
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIST, SITE, internalPathname, isNoindex, loadPage, pages, resolvesInDist } from '../support/dist.mjs';

const INDEXES = ['gc-fitness/blog/index.html', 'en/gc-fitness/blog/index.html'];
const RSS = ['gc-fitness/blog/rss.xml', 'en/gc-fitness/blog/rss.xml'];
const PRODUCT_PAGES = ['gc-fitness/index.html', 'en/gc-fitness/index.html', 'gc-fitness/coaches/index.html', 'en/gc-fitness/coaches/index.html'];

/** Páginas de post (no índice, no tag). */
const postPages = pages.filter((p) => /^(en\/)?gc-fitness\/blog\/(?!tag\/)[a-z0-9-]+\/index\.html$/.test(p));
const tagPages = pages.filter((p) => /^(en\/)?gc-fitness\/blog\/tag\/[a-z0-9-]+\/index\.html$/.test(p));

/** Precios de coaches (#583): ya están en main, pero esta rama nace antes, así que acá no existen en dist. */
const LINKS_BUILT_ELSEWHERE = new Set(['/gc-fitness/precios/', '/en/gc-fitness/pricing/']);

const jsonLdOf = (root) =>
  root
    .querySelectorAll('script[type="application/ld+json"]')
    .map((node) => JSON.parse(node.innerHTML));

test('the blog index exists in both locales with canonical, hreflang pair and RSS link', () => {
  for (const page of INDEXES) {
    assert.ok(fs.existsSync(path.join(DIST, page)), `${page} is missing`);
    const { root } = loadPage(page);
    const localePath = page.startsWith('en/') ? '/en/gc-fitness/blog/' : '/gc-fitness/blog/';
    assert.equal(root.querySelector('link[rel="canonical"]')?.getAttribute('href'), `${SITE}${localePath}`);
    assert.equal(root.querySelector('link[rel="alternate"][hreflang="es"]')?.getAttribute('href'), `${SITE}/gc-fitness/blog/`);
    assert.equal(root.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute('href'), `${SITE}/en/gc-fitness/blog/`);
    assert.equal(root.querySelector('link[rel="alternate"][type="application/rss+xml"]')?.getAttribute('href'), `${localePath}rss.xml`);
    assert.ok(root.querySelector('h1')?.text.trim(), `${page} has no h1`);
    assert.ok(root.querySelector('[data-audience-filter] button[data-audience="coaches"]'), `${page} lacks the audience chips`);
    assert.equal(isNoindex(root), false);
  }
});

test('the index of each locale lists only the posts of that locale, newest first', () => {
  for (const page of INDEXES) {
    const { root } = loadPage(page);
    const prefix = page.startsWith('en/') ? '/en/gc-fitness/blog/' : '/gc-fitness/blog/';
    const cards = root.querySelectorAll('[data-post-grid] .blog-card');
    const dates = [];
    for (const card of cards) {
      const href = card.querySelector('.blog-card-title a')?.getAttribute('href');
      assert.ok(href?.startsWith(prefix), `${page}: card links to ${href}`);
      assert.ok(resolvesInDist(href), `${page}: ${href} does not resolve`);
      dates.push(card.querySelector('time')?.getAttribute('datetime'));
      assert.ok(!card.querySelector('.blog-badge-draft'), `${page}: a draft is listed in a production build`);
    }
    const sorted = [...dates].sort().reverse();
    assert.deepEqual(dates, sorted, `${page}: cards are not newest first`);
  }
});

test('RSS feeds exist in both locales and only carry same-locale links', () => {
  for (const file of RSS) {
    const full = path.join(DIST, file);
    assert.ok(fs.existsSync(full), `${file} is missing`);
    const xml = fs.readFileSync(full, 'utf8');
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?><rss version="2\.0">/);
    assert.match(xml, /<channel><title>(Blog de Corvo|Corvo Blog)<\/title>/);
    const prefix = file.startsWith('en/') ? `${SITE}/en/gc-fitness/blog/` : `${SITE}/gc-fitness/blog/`;
    for (const [, link] of xml.matchAll(/<item>.*?<link>([^<]+)<\/link>/g)) {
      assert.ok(link.startsWith(prefix), `${file}: item link ${link} is off-locale`);
    }
  }
});

test('the sitemap exists and lists both blog indexes', () => {
  assert.ok(fs.existsSync(path.join(DIST, 'sitemap-index.xml')), 'sitemap-index.xml is missing');
  const xml = fs.readFileSync(path.join(DIST, 'sitemap-0.xml'), 'utf8');
  assert.match(xml, new RegExp(`<loc>${SITE}/gc-fitness/blog/</loc>`));
  assert.match(xml, new RegExp(`<loc>${SITE}/en/gc-fitness/blog/</loc>`));
  assert.doesNotMatch(xml, /gc-fitness\/start\//, 'noindex redirect pages must stay out of the sitemap');
  for (const page of postPages) {
    const { root } = loadPage(page);
    const url = `${SITE}/${page.replace(/index\.html$/, '')}`;
    if (isNoindex(root)) assert.doesNotMatch(xml, new RegExp(`<loc>${url}</loc>`), `${page} is noindex but in the sitemap`);
    else assert.match(xml, new RegExp(`<loc>${url}</loc>`), `${page} is missing from the sitemap`);
  }
});

test('Corvo product pages link to the blog from the section nav and the footer', () => {
  for (const page of PRODUCT_PAGES) {
    const { root } = loadPage(page);
    const blogPath = page.startsWith('en/') ? '/en/gc-fitness/blog' : '/gc-fitness/blog';
    const navLink = root.querySelectorAll('.pg-story-nav a').find((a) => a.getAttribute('href') === blogPath);
    assert.ok(navLink, `${page}: section nav lacks Blog`);
    assert.equal(navLink.text.trim(), 'Blog');
    const footerLink = root.querySelectorAll('.footer-nav-product a').find((a) => a.getAttribute('href') === blogPath);
    assert.ok(footerLink, `${page}: footer lacks Blog`);
  }
});

test('each post page has BlogPosting JSON-LD, FAQPage JSON-LD when it has a FAQ, a CTA and no broken screenshot', () => {
  for (const page of postPages) {
    const { root, html } = loadPage(page);
    const lang = page.startsWith('en/') ? 'en' : 'es';
    const ld = jsonLdOf(root);
    const posting = ld.find((item) => item['@type'] === 'BlogPosting');
    assert.ok(posting, `${page}: no BlogPosting JSON-LD`);
    assert.equal(posting.headline, root.querySelector('h1')?.text.trim());
    assert.match(posting.datePublished, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(ld.find((item) => item['@type'] === 'BreadcrumbList'), `${page}: no BreadcrumbList JSON-LD`);

    const faqItems = root.querySelectorAll('.blog-faq-item');
    const faq = ld.find((item) => item['@type'] === 'FAQPage');
    if (faqItems.length > 0) {
      assert.ok(faq, `${page}: has a FAQ block but no FAQPage JSON-LD`);
      assert.equal(faq.mainEntity.length, faqItems.length);
    } else {
      assert.equal(faq, undefined, `${page}: FAQPage JSON-LD without a FAQ block`);
    }

    assert.ok(root.querySelector('.blog-post-author'), `${page}: no byline`);
    const cta = root.querySelector('[data-cta]');
    assert.ok(cta, `${page}: no CTA`);
    if (cta.getAttribute('data-cta') === 'apps') {
      assert.ok(cta.querySelector('[data-store="ios"] img'), `${page}: App Store badge missing`);
      assert.ok(cta.querySelector('[data-store="android"] img'), `${page}: Google Play badge missing`);
    } else {
      const pricing = lang === 'es' ? '/gc-fitness/precios/' : '/en/gc-fitness/pricing/';
      assert.ok(cta.querySelector(`a[href="${pricing}"]`), `${page}: coaches CTA lacks the pricing link`);
      assert.ok(cta.querySelector('a[href$="/gc-fitness/coaches/#contacto"]'), `${page}: coaches CTA lacks «Hablemos»`);
    }

    for (const img of root.querySelectorAll('.blog-prose img')) {
      const src = img.getAttribute('src') ?? '';
      if (src.startsWith('/gc-fitness/blog/')) assert.ok(resolvesInDist(src), `${page}: <img src="${src}"> is missing from dist`);
      assert.ok(img.closest('figure.blog-figure'), `${page}: <img src="${src}"> is not inside a figure`);
    }
    for (const figure of root.querySelectorAll('.blog-figure-pending')) {
      const src = figure.getAttribute('data-pending-src');
      assert.equal(resolvesInDist(src), false, `${page}: ${src} exists but was rendered as a placeholder`);
      assert.match(figure.text, /Captura en camino|Screenshot coming soon/);
    }

    if (html.includes('data-credit="wger"')) assert.match(html, /href="https:\/\/wger\.de"/);

    for (const a of root.querySelectorAll('a[href]')) {
      const pathname = internalPathname(a.getAttribute('href'), page);
      if (!pathname || LINKS_BUILT_ELSEWHERE.has(pathname)) continue;
      assert.ok(resolvesInDist(pathname), `${page}: link to ${pathname} does not resolve`);
    }
  }
});

test('an untranslated post is mirrored in the other locale as noindex with canonical to the original', () => {
  for (const page of postPages) {
    const { root } = loadPage(page);
    const note = root.querySelector('[data-fallback-from]');
    const canonical = root.querySelector('link[rel="canonical"]')?.getAttribute('href');
    const own = `${SITE}/${page.replace(/index\.html$/, '')}`;
    if (!note) {
      assert.equal(canonical, own, `${page}: canonical should be itself`);
      assert.equal(isNoindex(root), false, `${page}: a real post must be indexable`);
      continue;
    }
    assert.equal(isNoindex(root), true, `${page}: mirror must be noindex`);
    assert.notEqual(canonical, own, `${page}: mirror canonical must point to the original`);
    assert.ok(resolvesInDist(new URL(canonical).pathname), `${page}: canonical ${canonical} does not resolve`);
    const from = note.getAttribute('data-fallback-from');
    assert.equal(root.querySelector(`link[rel="alternate"][hreflang="${from}"]`)?.getAttribute('href'), canonical);
    assert.equal(root.querySelector(`link[rel="alternate"][hreflang="${from === 'es' ? 'en' : 'es'}"]`), null, `${page}: mirror must not claim an hreflang for itself`);
  }
});

test('tag pages exist for the tags the index advertises and list only matching posts', () => {
  for (const index of INDEXES) {
    const { root } = loadPage(index);
    for (const chip of root.querySelectorAll('.blog-tag-nav a[rel="tag"]')) {
      const href = chip.getAttribute('href');
      assert.ok(resolvesInDist(href), `${index}: tag page ${href} is missing`);
    }
  }
  for (const page of tagPages) {
    const { root } = loadPage(page);
    assert.ok(root.querySelector('.blog-tag-nav a[aria-current="page"]'), `${page}: active tag chip missing`);
    assert.ok(root.querySelectorAll('[data-post-grid] .blog-card').length > 0, `${page}: a tag page with no posts`);
  }
});

test('the audience filter can actually hide a card: the stylesheet of the index gives `.blog-card[hidden]` display none', () => {
  // El filtro pone `hidden` en la card; `.blog-card { display: flex }` le gana a la hoja del
  // navegador, así que sin una regla propia las 49 cards seguían visibles con la pastilla marcada.
  for (const page of INDEXES) {
    const { root } = loadPage(page);
    const css = root
      .querySelectorAll('link[rel="stylesheet"]')
      .map((link) => internalPathname(link.getAttribute('href'), page))
      .filter(Boolean)
      .map((href) => fs.readFileSync(path.join(DIST, href), 'utf8'))
      .concat(root.querySelectorAll('style').map((node) => node.innerHTML))
      .join('\n');
    assert.match(css, /\.blog-card(\[[^\]]*\])*\[hidden\](\[[^\]]*\])*\s*\{\s*display:\s*none/, `${page}: no rule hides a filtered card`);
  }
});
