// Helpers puros del blog (sin `astro:content`): rutas, ids, imágenes, placeholders.
// Los usan las páginas, los tests unitarios y `scripts/blog-check.mjs`.
import {
  BLOG_FILE_RE,
  BLOG_IMAGE_PREFIX,
  BLOG_IMAGE_RE,
  type BlogLocale,
} from './schema.ts';

export interface BlogId {
  slug: string;
  locale: BlogLocale;
}

/** `empezar-con-corvo.es` (id del glob loader) o `empezar-con-corvo.es.md` → { slug, locale }. */
export function parseBlogId(idOrFile: string): BlogId | null {
  const file = /\.mdx?$/.test(idOrFile) ? idOrFile : `${idOrFile}.md`;
  const m = BLOG_FILE_RE.exec(file);
  if (!m) return null;
  return { slug: m[1], locale: m[2] as BlogLocale };
}

const localePrefix = (lang: BlogLocale) => (lang === 'es' ? '' : '/en');

export function blogIndexPath(lang: BlogLocale): string {
  return `${localePrefix(lang)}/gc-fitness/blog/`;
}

export function blogPostPath(lang: BlogLocale, slug: string): string {
  return `${localePrefix(lang)}/gc-fitness/blog/${slug}/`;
}

export function blogTagPath(lang: BlogLocale, tag: string): string {
  return `${localePrefix(lang)}/gc-fitness/blog/tag/${tagSlug(tag)}/`;
}

export function blogRssPath(lang: BlogLocale): string {
  return `${localePrefix(lang)}/gc-fitness/blog/rss.xml`;
}

/** «Sobrecarga progresiva» → `sobrecarga-progresiva`. */
export function tagSlug(tag: string): string {
  return tag
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface MarkdownImage {
  src: string;
  alt: string;
}

/** Imágenes `![alt](src)` del cuerpo markdown, en orden de aparición. */
export function extractMarkdownImages(body: string): MarkdownImage[] {
  const out: MarkdownImage[] = [];
  const re = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    out.push({ alt: m[1], src: m[2] });
  }
  return out;
}

export function isBlogImagePath(src: string): boolean {
  return src.startsWith(BLOG_IMAGE_PREFIX);
}

/**
 * Qué está mal en la ruta de una captura, o `null` si cumple la convención
 * `/gc-fitness/blog/<slug>/NN-<screen>-<ios|android|web|watch>-<es|en>.webp` para ESTE post.
 */
export function blogImageConventionError(src: string, post: BlogId): string | null {
  if (!isBlogImagePath(src)) return null; // una imagen externa o de otra carpeta no es del contrato
  const m = BLOG_IMAGE_RE.exec(src);
  if (!m) return `no sigue /gc-fitness/blog/<slug>/NN-<screen>-<ios|android|web|watch>-<es|en>.webp`;
  if (m[1] !== post.slug) return `está en la carpeta de «${m[1]}» y el post es «${post.slug}»`;
  if (m[5] !== post.locale) return `es una captura «${m[5]}» dentro del post «${post.locale}»`;
  return null;
}

export interface FigureCopy {
  pending: string;
}

export const FIGURE_COPY: Record<BlogLocale, FigureCopy> = {
  es: { pending: 'Captura en camino' },
  en: { pending: 'Screenshot coming soon' },
};

const escapeAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface FigureResult {
  html: string;
  images: Array<MarkdownImage & { exists: boolean }>;
}

/**
 * Post-proceso del HTML que rinde el markdown: cada `<img>` del post pasa a ser una
 * `<figure>` con el alt como pie; si el archivo todavía no está en `public/`, en su lugar va
 * un placeholder neutro (caja punteada con el alt y «Captura en camino») en vez de una imagen
 * rota. Se hace sobre el HTML ya rendido —y no con un plugin rehype— para que el caché del
 * content layer de Astro no congele el placeholder cuando la captura aparezca después.
 */
export function decorateBlogFigures(
  html: string,
  lang: BlogLocale,
  exists: (src: string) => boolean,
): FigureResult {
  const images: FigureResult['images'] = [];
  const copy = FIGURE_COPY[lang];

  const renderImg = (attrs: string): string => {
    const src = /\bsrc="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const alt = /\balt="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const present = !isBlogImagePath(src) || exists(src);
    images.push({ src, alt, exists: present });
    const caption = alt ? `<figcaption>${alt}</figcaption>` : '';
    if (present) {
      return `<figure class="blog-figure"><img src="${escapeAttr(src)}" alt="${alt}" loading="lazy" decoding="async">${caption}</figure>`;
    }
    return (
      `<figure class="blog-figure blog-figure-pending" data-pending-src="${escapeAttr(src)}">` +
      `<div class="blog-figure-placeholder" role="img" aria-label="${alt}">` +
      `<span class="blog-figure-placeholder-alt">${alt}</span>` +
      `<span class="blog-figure-placeholder-note">${copy.pending}</span>` +
      `</div>${caption}</figure>`
    );
  };

  // Una imagen sola en su párrafo (lo que emite markdown para `![alt](src)` en una línea) se
  // reemplaza con el párrafo incluido; una imagen inline dentro de texto se decora igual (una
  // figure dentro de un p no es HTML válido, pero es preferible al enlace roto; los posts del
  // contrato usan la primera forma). Una sola pasada: así los <img> ya decorados no se re-visitan.
  const out = html.replace(
    /<p>\s*<img\b([^>]*?)\/?>\s*<\/p>|<img\b([^>]*?)\/?>/g,
    (_m, blockAttrs: string | undefined, inlineAttrs: string | undefined) =>
      blockAttrs !== undefined ? renderImg(blockAttrs) : renderImg(inlineAttrs ?? ''),
  );
  return { html: out, images };
}

/** Las que faltan en disco, sin repetir. */
export function missingImages(result: FigureResult): string[] {
  return [...new Set(result.images.filter((i) => !i.exists).map((i) => i.src))];
}

/** Puente entre el render de las páginas y el `astro:build:done` de la integración. */
export interface BlogPendingRegistry {
  images: Set<string>;
  posts: Set<string>;
}

export function pendingRegistry(): BlogPendingRegistry {
  const g = globalThis as unknown as { __corvoBlogPending?: BlogPendingRegistry };
  if (!g.__corvoBlogPending) g.__corvoBlogPending = { images: new Set(), posts: new Set() };
  return g.__corvoBlogPending;
}
