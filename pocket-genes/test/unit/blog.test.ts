// Blog de Corvo (#581): helpers puros + contrato de los posts que haya en src/content/blog.
// Con cero posts pasa (los posts entran por PRs aparte); con posts, es estricto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditBlogContent } from '../../src/blog/audit.ts';
import {
  blogImageConventionError,
  blogIndexPath,
  blogPostPath,
  blogTagPath,
  decorateBlogFigures,
  extractMarkdownImages,
  missingImages,
  parseBlogId,
  tagSlug,
} from '../../src/blog/lib.ts';
import { blogSchema } from '../../src/blog/schema.ts';
import { singleLocaleSlugs, sitemapFilter } from '../../src/blog/integration.mjs';

test('parseBlogId reads slug and locale from the glob id or the file name', () => {
  assert.deepEqual(parseBlogId('empezar-con-corvo.es'), { slug: 'empezar-con-corvo', locale: 'es' });
  assert.deepEqual(parseBlogId('empezar-con-corvo.en.md'), { slug: 'empezar-con-corvo', locale: 'en' });
  assert.equal(parseBlogId('Empezar.es.md'), null);
  assert.equal(parseBlogId('sin-idioma.md'), null);
  assert.equal(parseBlogId('post.fr.md'), null);
});

test('blog paths follow the site convention (es unprefixed, en under /en)', () => {
  assert.equal(blogIndexPath('es'), '/gc-fitness/blog/');
  assert.equal(blogIndexPath('en'), '/en/gc-fitness/blog/');
  assert.equal(blogPostPath('en', 'modo-rapido'), '/en/gc-fitness/blog/modo-rapido/');
  assert.equal(blogTagPath('es', 'Sobrecarga progresiva'), '/gc-fitness/blog/tag/sobrecarga-progresiva/');
  assert.equal(tagSlug('Hábitos & Recordatorios'), 'habitos-recordatorios');
});

test('extractMarkdownImages keeps document order and tolerates titles', () => {
  const body = 'a\n\n![Uno](/gc-fitness/blog/x/01-home-ios-es.webp)\n\ntexto ![Dos](/img/b.png "t")\n';
  assert.deepEqual(extractMarkdownImages(body), [
    { alt: 'Uno', src: '/gc-fitness/blog/x/01-home-ios-es.webp' },
    { alt: 'Dos', src: '/img/b.png' },
  ]);
});

test('blogImageConventionError enforces /gc-fitness/blog/<slug>/NN-<screen>-<platform>-<locale>.webp', () => {
  const post = { slug: 'modo-rapido', locale: 'es' as const };
  assert.equal(blogImageConventionError('/gc-fitness/blog/modo-rapido/01-inicio-ios-es.webp', post), null);
  assert.equal(blogImageConventionError('/gc-fitness/blog/modo-rapido/12-lista-de-series-watch-es.webp', post), null);
  assert.equal(blogImageConventionError('/gc-fitness/screenshots/dashboard.webp', post), null, 'fuera del prefijo no aplica');
  assert.match(blogImageConventionError('/gc-fitness/blog/modo-rapido/inicio.png', post) ?? '', /no sigue/);
  assert.match(blogImageConventionError('/gc-fitness/blog/otro/01-inicio-ios-es.webp', post) ?? '', /carpeta de «otro»/);
  assert.match(blogImageConventionError('/gc-fitness/blog/modo-rapido/01-inicio-ios-en.webp', post) ?? '', /captura «en»/);
  assert.match(blogImageConventionError('/gc-fitness/blog/modo-rapido/01-inicio-mac-es.webp', post) ?? '', /no sigue/);
});

test('decorateBlogFigures wraps present images in a figure and swaps missing ones for a placeholder', () => {
  const html =
    '<p>Intro</p>\n<p><img src="/gc-fitness/blog/x/01-home-ios-es.webp" alt="Pantalla de inicio"></p>\n' +
    '<p>Con <img src="/gc-fitness/blog/x/02-set-android-es.webp" alt="Serie"> inline</p>\n' +
    '<p><img src="/gc-fitness/screenshots/dashboard.webp" alt="Externa &amp; vieja"></p>';
  const exists = (src: string) => src.endsWith('01-home-ios-es.webp');
  const result = decorateBlogFigures(html, 'es', exists);

  assert.doesNotMatch(result.html, /<p>\s*<figure class="blog-figure">/, 'el párrafo que sólo tenía la imagen desaparece');
  assert.match(result.html, /<figure class="blog-figure"><img src="\/gc-fitness\/blog\/x\/01-home-ios-es.webp" alt="Pantalla de inicio" loading="lazy" decoding="async"><figcaption>Pantalla de inicio<\/figcaption><\/figure>/);
  assert.match(result.html, /<figure class="blog-figure blog-figure-pending" data-pending-src="\/gc-fitness\/blog\/x\/02-set-android-es.webp"><div class="blog-figure-placeholder" role="img" aria-label="Serie"><span class="blog-figure-placeholder-alt">Serie<\/span><span class="blog-figure-placeholder-note">Captura en camino<\/span><\/div><figcaption>Serie<\/figcaption><\/figure>/);
  assert.doesNotMatch(result.html, /<img src="\/gc-fitness\/blog\/x\/02-set-android-es.webp"/, 'una captura que falta nunca sale como <img>');
  assert.match(result.html, /<img src="\/gc-fitness\/screenshots\/dashboard.webp" alt="Externa &amp; vieja"/, 'fuera del prefijo del blog no se chequea el disco');
  assert.deepEqual(missingImages(result), ['/gc-fitness/blog/x/02-set-android-es.webp']);
  assert.equal(result.images.length, 3);

  assert.match(decorateBlogFigures('<p><img src="/gc-fitness/blog/x/01-a-ios-en.webp" alt="A"></p>', 'en', () => false).html, /Screenshot coming soon/);
});

test('blogSchema applies the contract defaults and limits', () => {
  const minimal = blogSchema.parse({
    title: 'T',
    description: 'D',
    audience: 'coaches',
    tags: [],
    publishedAt: '2026-12-11',
  });
  assert.deepEqual(minimal.faq, []);
  assert.deepEqual(minimal.related, []);
  assert.deepEqual(minimal.appLinks, []);
  assert.equal(minimal.showsExerciseGifs, false);
  assert.equal(minimal.draft, false);
  assert.ok(minimal.publishedAt instanceof Date);

  assert.equal(blogSchema.safeParse({ ...minimal, audience: 'fans' }).success, false);
  assert.equal(blogSchema.safeParse({ ...minimal, description: 'x'.repeat(161) }).success, false);
  assert.equal(blogSchema.safeParse({ ...minimal, related: ['Con Mayúsculas'] }).success, false);
  assert.equal(blogSchema.safeParse({ ...minimal, faq: [{ q: 'sin respuesta' }] }).success, false);
});

test('sitemapFilter drops the noindex redirects and the untranslated mirrors only', () => {
  const filter = sitemapFilter({ 'solo-espanol': 'es' });
  assert.equal(filter('https://goldencrowvs.com/gc-fitness/start/'), false);
  assert.equal(filter('https://goldencrowvs.com/en/gc-fitness/start/'), false);
  assert.equal(filter('https://goldencrowvs.com/gc-fitness/blog/solo-espanol/'), true);
  assert.equal(filter('https://goldencrowvs.com/en/gc-fitness/blog/solo-espanol/'), false);
  assert.equal(filter('https://goldencrowvs.com/en/gc-fitness/blog/otro/'), true);
  assert.equal(filter('https://goldencrowvs.com/en/gc-fitness/blog/tag/rutinas/'), true);
  assert.equal(filter('https://goldencrowvs.com/pocket-genes/'), true);
  assert.deepEqual(singleLocaleSlugs(['a.es.md', 'a.en.md', 'b.es.md', 'c.en.mdx']), { b: 'es', c: 'en' });
});

test('every post in src/content/blog honours the contract (file name, frontmatter, pairs, image convention)', () => {
  const audit = auditBlogContent();
  for (const warning of audit.warnings) console.log(`[blog] aviso: ${warning}`);
  assert.deepEqual(audit.errors, [], `posts fuera de contrato:\n${audit.errors.join('\n')}`);
  for (const post of audit.posts) {
    assert.match(post.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(post.data.title.length > 0, `${post.file}: título vacío`);
  }
});
