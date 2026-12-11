// Lado Astro del blog: lee la colección y arma el modelo que consumen las páginas.
// Todo lo que no necesita `astro:content` está en `lib.ts` (y es testeable con Node).
import { getCollection, type CollectionEntry } from 'astro:content';
import { publicFileExists } from './content-files.mjs';
import {
  blogPostPath,
  decorateBlogFigures,
  extractMarkdownImages,
  missingImages,
  parseBlogId,
  pendingRegistry,
  tagSlug,
  type FigureResult,
} from './lib.ts';
import type { BlogAudience, BlogLocale } from './schema.ts';

export type BlogEntry = CollectionEntry<'blog'>;

export interface BlogPost {
  entry: BlogEntry;
  slug: string;
  locale: BlogLocale;
  data: BlogEntry['data'];
  /** Ruta del post EN SU idioma. */
  path: string;
  /** Imagen para la card: heroImage o la primera del cuerpo, sólo si ya existe en `public/`. */
  cardImage: { src: string; alt: string } | null;
  /** Todas las imágenes del cuerpo (`![alt](src)`), existan o no. */
  images: Array<{ src: string; alt: string; exists: boolean }>;
}

export const DEFAULT_OG_IMAGE = '/gc-fitness/og-image.png';

/** En dev se ven los borradores; en el build de producción no existen. */
export const includeDrafts = import.meta.env.DEV;

let cache: Promise<BlogPost[]> | null = null;

function toPost(entry: BlogEntry): BlogPost | null {
  const id = parseBlogId(entry.id);
  if (!id) {
    console.warn(`[blog] «${entry.id}» no sigue <slug>.<es|en>.md y se ignora`);
    return null;
  }
  const images = extractMarkdownImages(entry.body ?? '').map((img) => ({
    ...img,
    exists: !img.src.startsWith('/gc-fitness/blog/') || publicFileExists(img.src),
  }));
  const hero = entry.data.heroImage;
  const heroExists = hero ? publicFileExists(hero) : false;
  const firstExisting = images.find((i) => i.exists);
  const cardImage = heroExists && hero
    ? { src: hero, alt: entry.data.title }
    : firstExisting
      ? { src: firstExisting.src, alt: firstExisting.alt }
      : null;
  return {
    entry,
    slug: id.slug,
    locale: id.locale,
    data: entry.data,
    path: blogPostPath(id.locale, id.slug),
    cardImage,
    images,
  };
}

/** Todos los posts publicables (sin borradores en producción), más nuevos primero. */
export async function getBlogPosts(): Promise<BlogPost[]> {
  if (!cache) {
    cache = getCollection('blog', (e) => includeDrafts || !e.data.draft).then((entries) =>
      entries
        .map(toPost)
        .filter((p): p is BlogPost => p !== null)
        .sort(byNewest),
    );
  }
  return cache;
}

export function byNewest(a: BlogPost, b: BlogPost): number {
  const d = b.data.publishedAt.getTime() - a.data.publishedAt.getTime();
  return d !== 0 ? d : a.slug.localeCompare(b.slug);
}

export async function getBlogPostsFor(lang: BlogLocale, audience?: BlogAudience): Promise<BlogPost[]> {
  const all = await getBlogPosts();
  return all.filter((p) => p.locale === lang && (!audience || p.data.audience === audience));
}

export async function findBlogPost(lang: BlogLocale, slug: string): Promise<BlogPost | undefined> {
  const all = await getBlogPosts();
  return all.find((p) => p.locale === lang && p.slug === slug);
}

export interface TagInfo {
  tag: string;
  slug: string;
  count: number;
}

/** Tags de un idioma, con su slug de ruta y cuántos posts tienen cada uno; por frecuencia y nombre. */
export function collectTags(posts: BlogPost[]): TagInfo[] {
  const map = new Map<string, TagInfo>();
  for (const post of posts) {
    for (const tag of post.data.tags) {
      const slug = tagSlug(tag);
      if (!slug) continue;
      const info = map.get(slug) ?? { tag, slug, count: 0 };
      info.count += 1;
      map.set(slug, info);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Relacionados: los de `related` que existan en este idioma, completados con la misma audiencia. */
export function relatedPosts(post: BlogPost, pool: BlogPost[], max = 3): BlogPost[] {
  const sameLocale = pool.filter((p) => p.locale === post.locale && p.slug !== post.slug);
  const explicit = post.data.related
    .map((slug) => sameLocale.find((p) => p.slug === slug))
    .filter((p): p is BlogPost => Boolean(p));
  const out: BlogPost[] = [...explicit];
  for (const candidate of sameLocale) {
    if (out.length >= max) break;
    if (candidate.data.audience === post.data.audience && !out.includes(candidate)) out.push(candidate);
  }
  return out.slice(0, max);
}

/** HTML del cuerpo con las figuras decoradas; registra las capturas pendientes para el aviso del build. */
export function renderBlogBody(post: BlogPost, lang: BlogLocale): FigureResult {
  const html = post.entry.rendered?.html ?? '';
  const result = decorateBlogFigures(html, lang, publicFileExists);
  const missing = missingImages(result);
  if (missing.length > 0) {
    const registry = pendingRegistry();
    missing.forEach((src) => registry.images.add(src));
    registry.posts.add(post.entry.id);
  }
  return result;
}

export interface Heading {
  depth: number;
  slug: string;
  text: string;
}

export function blogHeadings(post: BlogPost): Heading[] {
  const headings = (post.entry.rendered?.metadata?.headings ?? []) as Heading[];
  return headings.filter((h) => h.depth === 2);
}

/** Imagen Open Graph del post: heroImage → primera captura existente → la tarjeta genérica de Corvo. */
export function ogImageFor(post: BlogPost): { src: string; isDefault: boolean } {
  if (post.cardImage) return { src: post.cardImage.src, isDefault: false };
  return { src: DEFAULT_OG_IMAGE, isDefault: true };
}
