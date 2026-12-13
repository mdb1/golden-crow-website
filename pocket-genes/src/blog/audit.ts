// Auditoría de los posts en disco, sin Astro: la comparten `test/unit/blog.test.ts` (falla el
// build si un post rompe el contrato) y `scripts/blog-check.mjs` (lista capturas pendientes;
// con `--strict` también falla por ellas).
import { listBlogFiles, publicFileExists, readBlogFile } from './content-files.mjs';
import { blogImageConventionError, extractMarkdownImages, parseBlogId } from './lib.ts';
import { blogSchema, type BlogFrontmatter, type BlogLocale } from './schema.ts';

export interface AuditedPost {
  file: string;
  slug: string;
  locale: BlogLocale;
  data: BlogFrontmatter;
  body: string;
  /** Capturas `/gc-fitness/blog/…` que el post referencia y no están en `public/`. */
  pending: string[];
}

export interface BlogAudit {
  posts: AuditedPost[];
  /** Violaciones del contrato: el build debe fallar. */
  errors: string[];
  /** Cosas que conviene mirar pero no bloquean (related a posts que no existen todavía…). */
  warnings: string[];
  /** Capturas pendientes de posts publicables (no borradores), sin repetir. */
  pending: Array<{ post: string; src: string }>;
}

interface AuditOptions {
  dir?: string;
  publicDir?: string;
}

export function auditBlogContent(options: AuditOptions = {}): BlogAudit {
  const files = listBlogFiles(options.dir);
  const errors: string[] = [];
  const warnings: string[] = [];
  const posts: AuditedPost[] = [];

  for (const file of files) {
    const id = parseBlogId(file);
    if (!id) {
      errors.push(`${file}: el nombre debe ser <slug>.<es|en>.md con slug kebab-case ASCII`);
      continue;
    }
    const { frontmatter, body } = readBlogFile(file, options.dir);
    if (frontmatter === null || typeof frontmatter !== 'object') {
      errors.push(`${file}: no tiene bloque de frontmatter (--- … ---)`);
      continue;
    }
    const parsed = blogSchema.safeParse(frontmatter);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${file}: frontmatter.${issue.path.join('.') || '(raíz)'} — ${issue.message}`);
      }
      continue;
    }
    const data = parsed.data;
    const images = extractMarkdownImages(body);
    for (const img of images) {
      const problem = blogImageConventionError(img.src, id);
      if (problem) errors.push(`${file}: la imagen ${img.src} ${problem}`);
      if (!img.alt.trim()) errors.push(`${file}: la imagen ${img.src} no tiene alt`);
    }
    if (data.heroImage) {
      const problem = blogImageConventionError(data.heroImage, id);
      if (problem) errors.push(`${file}: heroImage ${data.heroImage} ${problem}`);
    }
    if (!data.draft && !/^##\s+\S/m.test(body)) {
      errors.push(`${file}: el cuerpo no tiene ninguna sección H2 (## …)`);
    }
    const pending = [
      ...images.map((i) => i.src),
      ...(data.heroImage ? [data.heroImage] : []),
    ].filter((src) => src.startsWith('/gc-fitness/blog/') && !publicFileExists(src, options.publicDir));
    posts.push({ file, slug: id.slug, locale: id.locale, data, body, pending: [...new Set(pending)] });
  }

  // Pares: un post publicable tiene que existir en los dos idiomas (los borradores pueden ir de a uno).
  const bySlug = new Map<string, AuditedPost[]>();
  for (const post of posts) bySlug.set(post.slug, [...(bySlug.get(post.slug) ?? []), post]);
  const slugs = new Set(bySlug.keys());
  for (const [slug, group] of bySlug) {
    const locales = new Set(group.map((p) => p.locale));
    const publishable = group.some((p) => !p.data.draft);
    for (const locale of ['es', 'en'] as const) {
      if (!locales.has(locale)) {
        const msg = `${slug}: falta ${slug}.${locale}.md`;
        if (publishable) errors.push(msg);
        else warnings.push(`${msg} (borrador: se tolera)`);
      }
    }
    if (locales.size === 2) {
      const [a, b] = group;
      if (a.data.audience !== b.data.audience) errors.push(`${slug}: audience distinta en es (${a.data.audience}) y en (${b.data.audience})`);
      if (Boolean(a.data.draft) !== Boolean(b.data.draft)) warnings.push(`${slug}: draft distinto en es y en`);
    }
    for (const post of group) {
      for (const rel of post.data.related) {
        if (!slugs.has(rel)) warnings.push(`${post.file}: related «${rel}» no existe (todavía)`);
      }
    }
  }

  const pending: BlogAudit['pending'] = [];
  for (const post of posts) {
    if (post.data.draft) continue;
    for (const src of post.pending) pending.push({ post: post.file, src });
  }

  return { posts, errors, warnings, pending };
}
