#!/usr/bin/env node
// Capturas del blog de Corvo (#582): convierte los PNG crudos en los .webp que los posts
// referencian.
//
//   node scripts/blog-shots.mjs --raw <dir> [--slug <slug>] [--dry-run] [--strict] [--credits]
//
// Por cada imagen `/gc-fitness/blog/<slug>/<name>.webp` que nombra un post
// (`src/content/blog/*.md`, cuerpo + `heroImage`, borradores incluidos) busca
// `<raw>/<slug>/<name>.png` (o `.jpg` / `.jpeg`), la achica a 1200 px de ancho si es de
// teléfono (`-ios-` / `-android-`) o a 1600 px si es `-web-` / `-watch-` (nunca agranda),
// la pasa a webp calidad 82 y la escribe en `public/gc-fitness/blog/<slug>/<name>.webp`.
// Si el crudo no está, la cuenta como faltante; una captura que ya existe en `public/` y no
// tiene crudo se deja como está.
//
//   --dry-run  no escribe nada: sólo dice qué convertiría.
//   --strict   exit 1 si falta algún crudo (útil cuando se espera el set completo).
//   --credits  lista los posts con `showsExerciseGifs: true` (el layout ya rinde el crédito
//              wger; es un recordatorio de que esas capturas muestran GIFs CC BY-SA).
//
// Node ≥ 22.18 (type stripping nativo: importa los .ts del sitio sin compilar).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BLOG_DIR, PUBLIC_DIR, listBlogFiles, readBlogFile } from '../src/blog/content-files.mjs';
import { extractMarkdownImages, parseBlogId } from '../src/blog/lib.ts';
import { BLOG_IMAGE_RE } from '../src/blog/schema.ts';

export const WEBP_QUALITY = 82;
export const MAX_WIDTH = { ios: 1200, android: 1200, web: 1600, watch: 1600 };
export const RAW_EXTENSIONS = ['.png', '.jpg', '.jpeg'];
export const WGER_CREDIT =
  'Animaciones de ejercicios: wger (https://wger.de), CC BY-SA 4.0 — el layout lo rinde solo con showsExerciseGifs: true.';

/**
 * Todas las capturas `/gc-fitness/blog/…` que referencian los posts, sin repetir, en orden de
 * archivo. Cada una: `{ src, slug, name, platform, locale, posts: [archivo…] }`.
 */
export function collectBlogImages({ dir = BLOG_DIR, slug } = {}) {
  const bySrc = new Map();
  for (const file of listBlogFiles(dir)) {
    const id = parseBlogId(file);
    if (!id || (slug && id.slug !== slug)) continue;
    const { frontmatter, body } = readBlogFile(file, dir);
    const srcs = extractMarkdownImages(body).map((img) => img.src);
    if (frontmatter && typeof frontmatter.heroImage === 'string') srcs.push(frontmatter.heroImage);
    for (const src of srcs) {
      const m = BLOG_IMAGE_RE.exec(src);
      if (!m) continue; // fuera de la convención: blog:check ya lo marca como error
      const entry = bySrc.get(src) ?? {
        src,
        slug: m[1],
        name: path.posix.basename(src, '.webp'),
        platform: m[4],
        locale: m[5],
        posts: [],
      };
      if (!entry.posts.includes(file)) entry.posts.push(file);
      bySrc.set(src, entry);
    }
  }
  return [...bySrc.values()];
}

/** Posts con `showsExerciseGifs: true` (para `--credits`). */
export function postsWithExerciseGifs({ dir = BLOG_DIR, slug } = {}) {
  return listBlogFiles(dir).filter((file) => {
    const id = parseBlogId(file);
    if (!id || (slug && id.slug !== slug)) return false;
    const { frontmatter } = readBlogFile(file, dir);
    return Boolean(frontmatter && frontmatter.showsExerciseGifs === true);
  });
}

/** `<raw>/<slug>/<name>.(png|jpg|jpeg)` que exista, o `null`. */
export function findRawFile(rawDir, image) {
  for (const ext of RAW_EXTENSIONS) {
    const candidate = path.join(rawDir, image.slug, `${image.name}${ext}`);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** Qué hacer con cada captura: `{ image, raw: ruta|null, out: ruta del webp, exists }`. */
export function planBlogShots({ rawDir, dir = BLOG_DIR, publicDir = PUBLIC_DIR, slug } = {}) {
  return collectBlogImages({ dir, slug }).map((image) => {
    const out = path.join(publicDir, image.src);
    return { image, raw: findRawFile(rawDir, image), out, exists: fs.existsSync(out) };
  });
}

/** PNG/JPG → webp con el ancho máximo de su plataforma. Devuelve `{ width, height, bytes }`. */
export async function convertShot(raw, out, platform) {
  const { default: sharp } = await import('sharp');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const info = await sharp(raw)
    .rotate()
    .resize({ width: MAX_WIDTH[platform] ?? 1600, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toFile(out);
  return { width: info.width, height: info.height, bytes: info.size };
}

/**
 * Corre el plan. `log` recibe líneas de texto. Devuelve
 * `{ converted, missing, kept, byPlatform: { <plat>: { converted, missing } } }`.
 */
export async function runBlogShots({
  rawDir,
  dir = BLOG_DIR,
  publicDir = PUBLIC_DIR,
  slug,
  dryRun = false,
  log = console.log,
} = {}) {
  const plan = planBlogShots({ rawDir, dir, publicDir, slug });
  const result = { converted: [], missing: [], kept: [], byPlatform: {} };
  const bump = (platform, key) => {
    result.byPlatform[platform] ??= { converted: 0, missing: 0 };
    result.byPlatform[platform][key] += 1;
  };
  for (const step of plan) {
    const { image } = step;
    if (!step.raw) {
      bump(image.platform, 'missing');
      result.missing.push(image.src);
      if (step.exists) result.kept.push(image.src);
      continue;
    }
    bump(image.platform, 'converted');
    result.converted.push(image.src);
    if (dryRun) {
      log(`  (dry-run) ${path.relative(rawDir, step.raw)} → public${image.src}`);
      continue;
    }
    const info = await convertShot(step.raw, step.out, image.platform);
    log(`  ✓ public${image.src} (${info.width}×${info.height}, ${Math.round(info.bytes / 1024)} KB)`);
  }
  return result;
}

function parseArgs(argv) {
  const opts = { dryRun: false, strict: false, credits: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--raw') opts.rawDir = argv[++i];
    else if (arg === '--slug') opts.slug = argv[++i];
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--credits') opts.credits = true;
    else throw new Error(`argumento desconocido: ${arg}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.credits) {
    const posts = postsWithExerciseGifs({ slug: opts.slug });
    console.log(`[blog-shots] ${posts.length} post(s) con showsExerciseGifs: true`);
    for (const post of posts) console.log(`  ${post}`);
    console.log(`  ${WGER_CREDIT}`);
    if (!opts.rawDir) return;
  }
  if (!opts.rawDir) {
    console.error('uso: node scripts/blog-shots.mjs --raw <dir> [--slug <slug>] [--dry-run] [--strict] [--credits]');
    process.exit(2);
  }
  const rawDir = path.resolve(opts.rawDir);
  if (!fs.existsSync(rawDir)) {
    console.error(`[blog-shots] no existe la carpeta de crudos: ${rawDir}`);
    process.exit(2);
  }
  console.log(`[blog-shots] crudos: ${rawDir}${opts.slug ? ` · post: ${opts.slug}` : ''}${opts.dryRun ? ' · dry-run' : ''}`);
  const result = await runBlogShots({ rawDir, slug: opts.slug, dryRun: opts.dryRun });
  console.log(`[blog-shots] ${result.converted.length} convertida(s), ${result.missing.length} sin crudo` +
    (result.kept.length ? ` (${result.kept.length} de ésas ya están en public/ y se dejan)` : ''));
  for (const [platform, counts] of Object.entries(result.byPlatform).sort()) {
    console.log(`  ${platform.padEnd(8)} convertidas ${String(counts.converted).padStart(3)} · faltan ${String(counts.missing).padStart(3)}`);
  }
  if (opts.strict && result.missing.length > 0) {
    for (const src of result.missing) console.error(`  falta ${src}`);
    console.error('[blog-shots] --strict: faltan crudos');
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`[blog-shots] ${error.message}`);
    process.exit(1);
  });
}
