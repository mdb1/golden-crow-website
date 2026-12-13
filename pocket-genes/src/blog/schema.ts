// Contrato de un post del blog de Corvo (golden-crow-website#581).
//
// Los posts viven en `src/content/blog/<slug>.<es|en>.md`. Este módulo es la ÚNICA definición
// del frontmatter: lo consume `src/content.config.ts` (Astro), `test/unit/blog.test.ts` y
// `scripts/blog-check.mjs` (Node puro), por eso importa `astro/zod` y no `astro:content`.
//
// ⚠️ Los nombres de los campos son un contrato con los posts ya escritos: no renombrar.
import { z } from 'astro/zod';

export const BLOG_AUDIENCES = ['usuarios', 'coaches', 'guias'] as const;
export type BlogAudience = (typeof BLOG_AUDIENCES)[number];

export const BLOG_LOCALES = ['es', 'en'] as const;
export type BlogLocale = (typeof BLOG_LOCALES)[number];

/** `kebab-case` ASCII, igual en los dos idiomas. */
export const BLOG_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `<slug>.<es|en>.md` (o `.mdx`). */
export const BLOG_FILE_RE = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.(es|en)\.mdx?$/;

/** Dónde viven las capturas de un post dentro de `public/`. */
export const BLOG_IMAGE_PREFIX = '/gc-fitness/blog/';

/**
 * `/gc-fitness/blog/<slug>/NN-<screen>-<ios|android|web|watch>-<es|en>.webp`.
 * Grupos: slug, NN, screen, platform, locale.
 */
export const BLOG_IMAGE_RE =
  /^\/gc-fitness\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)-(ios|android|web|watch)-(es|en)\.webp$/;

export const BLOG_DESCRIPTION_MAX = 160;

export const blogFaqSchema = z.object({
  q: z.string().min(1),
  a: z.string().min(1),
});

export const blogSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1).max(BLOG_DESCRIPTION_MAX),
  audience: z.enum(BLOG_AUDIENCES),
  tags: z.array(z.string().min(1)),
  publishedAt: z.coerce.date(),
  updatedAt: z.coerce.date().optional(),
  faq: z.array(blogFaqSchema).default([]),
  related: z.array(z.string().regex(BLOG_SLUG_RE)).default([]),
  /** Dónde linkea la app a este post (pantallas / ids internos). Sólo informativo. */
  appLinks: z.array(z.string()).default([]),
  /** Cuando es true, el post muestra el crédito wger CC-BY-SA debajo del cuerpo. */
  showsExerciseGifs: z.boolean().default(false),
  draft: z.boolean().default(false),
  heroImage: z.string().startsWith('/').optional(),
});

export type BlogFrontmatter = z.infer<typeof blogSchema>;
export type BlogFrontmatterInput = z.input<typeof blogSchema>;
