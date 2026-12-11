// Integración mínima del blog (#581): al terminar el build imprime UNA línea con las capturas
// que los posts referencian y todavía no están en `public/` (las páginas las registran en
// `globalThis.__corvoBlogPending` mientras rinden, ver `renderBlogBody` en `posts.ts`).
// También expone el filtro del sitemap: las páginas de un post que sólo existe en un idioma se
// generan igual en el otro (con aviso y `noindex`), y esas no van al sitemap.
import { listBlogFiles } from './content-files.mjs';

export function corvoBlog() {
  return {
    name: 'corvo-blog',
    hooks: {
      'astro:build:done': ({ logger }) => {
        const pending = globalThis.__corvoBlogPending;
        if (!pending || pending.images.size === 0) {
          logger.info('[blog] sin capturas pendientes');
          return;
        }
        logger.warn(
          `[blog] ${pending.images.size} capturas pendientes en ${pending.posts.size} post(s) — ` +
            'se renderizan como placeholder; `npm run blog:check` las lista',
        );
      },
    },
  };
}

/** Slugs que existen en un solo idioma → { slug: 'es' | 'en' } (el idioma que SÍ tiene el post). */
export function singleLocaleSlugs(files = listBlogFiles()) {
  const locales = new Map();
  for (const file of files) {
    const m = /^(.+)\.(es|en)\.mdx?$/.exec(file);
    if (!m) continue;
    const set = locales.get(m[1]) ?? new Set();
    set.add(m[2]);
    locales.set(m[1], set);
  }
  const out = {};
  for (const [slug, set] of locales) if (set.size === 1) out[slug] = [...set][0];
  return out;
}

/** `filter` para `@astrojs/sitemap`: fuera los redirects `noindex` y las páginas-espejo de un post sin traducción. */
export function sitemapFilter(singles = singleLocaleSlugs()) {
  return (page) => {
    const path = new URL(page).pathname;
    if (/^\/(en\/)?gc-fitness\/start\/?$/.test(path)) return false;
    const m = /^\/(en\/)?gc-fitness\/blog\/([a-z0-9-]+)\/?$/.exec(path);
    if (m && m[2] !== 'tag') {
      const lang = m[1] ? 'en' : 'es';
      const only = singles[m[2]];
      if (only && only !== lang) return false;
    }
    return true;
  };
}
