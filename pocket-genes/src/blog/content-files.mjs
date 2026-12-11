// Lectura del directorio de posts SIN Astro: la usan `astro.config.mjs` (filtro del sitemap),
// `scripts/blog-check.mjs` y los tests unitarios.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

export const BLOG_DIR = fileURLToPath(new URL('../content/blog/', import.meta.url));
export const PUBLIC_DIR = fileURLToPath(new URL('../../public/', import.meta.url));

/** Nombres de archivo de posts (sin ruta), ordenados. Vacío si la carpeta no existe. */
export function listBlogFiles(dir = BLOG_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.mdx?$/.test(f) && !f.startsWith('.'))
    .sort();
}

/** `{ frontmatter: unknown, body: string }` o `frontmatter: null` si no hay bloque `---`. */
export function splitFrontmatter(source) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!m) return { frontmatter: null, body: source };
  return { frontmatter: parseYaml(m[1]), body: m[2] };
}

export function readBlogFile(file, dir = BLOG_DIR) {
  const source = fs.readFileSync(path.join(dir, file), 'utf8');
  return { file, ...splitFrontmatter(source) };
}

export function publicFileExists(src, publicDir = PUBLIC_DIR) {
  const target = path.join(publicDir, decodeURIComponent(src));
  return target.startsWith(publicDir) && fs.existsSync(target) && fs.statSync(target).isFile();
}
