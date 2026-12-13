// Lectura del directorio de posts SIN Astro: la usan `astro.config.mjs` (filtro del sitemap),
// `scripts/blog-check.mjs` y los tests unitarios.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

// La raíz del sitio NO sale sólo de `import.meta.url`: en `astro build` este módulo se empaqueta
// en un chunk de prerender dentro de `dist/`, y `../../public/` apuntaba a una carpeta que no
// existe — toda captura se rendía como placeholder aunque estuviera en `public/` (#582). Se
// usa la ruta relativa al archivo cuando es la raíz real (Node, tests, scripts) y si no se sube
// desde el cwd hasta el `astro.config.mjs`.
function findSiteRoot() {
  const fromFile = fileURLToPath(new URL('../../', import.meta.url));
  if (fs.existsSync(path.join(fromFile, 'astro.config.mjs'))) return fromFile;
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'astro.config.mjs'))) return dir + path.sep;
    if (path.dirname(dir) === dir) return fromFile;
  }
}
const SITE_ROOT = findSiteRoot();

export const BLOG_DIR = path.join(SITE_ROOT, 'src', 'content', 'blog') + path.sep;
export const PUBLIC_DIR = path.join(SITE_ROOT, 'public') + path.sep;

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
