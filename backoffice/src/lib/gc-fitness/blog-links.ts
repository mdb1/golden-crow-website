// blog-links.ts — golden-crow-website#587 (épica #580; gemela en gc-fitness #1808 / #1809).
//
// La ÚNICA fuente de URLs del blog público de Corvo dentro del portal de coaches.
//
// El blog vive en el sitio Astro (`pocket-genes/`, GitHub Pages) y se publica en
//   https://goldencrowvs.com/gc-fitness/blog/<slug>/          (castellano, sin prefijo)
//   https://goldencrowvs.com/en/gc-fitness/blog/<slug>/       (inglés)
// El slug es el ID que comparten el sitio, este portal y las dos apps: kebab-case en
// castellano, igual en los dos idiomas (el idioma va en la URL, no en el slug) y con prefijo
// `coaches-` para los posts de coaches. Renombrar un slug es tocar el `.md`, esta lista y el
// gemelo de las apps en la misma tanda — nunca sólo uno (README raíz → «Blog de Corvo»).
//
// ── Por qué una lista cerrada y no un `string` ───────────────────────────────────────────
// `BLOG_SLUGS` es un tuple `as const`: `blogUrl()` sólo acepta un `BlogSlug`, así que un
// typo en una pantalla es un error de tipos y no un 404 en producción. Y
// `__tests__/blog-links.test.ts` exige que cada slug de la lista tenga su
// `pocket-genes/src/content/blog/<slug>.es.md` y `<slug>.en.md` en este checkout.
//
// ── `blog-links.pending.json` — la lista de los que todavía no existen ──────────────────
// Los posts se escriben en PRs aparte (#589–#637), así que al principio NINGUNO está en el
// repo. En vez de dejar el test en rojo o sin dientes, `blog-links.pending.json` enumera
// los slugs a los que se les PERMITE faltar. El test falla por un slug que falta y no está
// ahí, y por una entrada que no es un slug de `BLOG_SLUGS` (un typo en el JSON no puede
// "permitir" nada). Cuando un post entra al repo, sacá su slug del JSON en el mismo PR: el
// archivo se vacía con el tiempo y el test queda estricto solo. No borres el archivo
// vacío — el test lo lee siempre.
//
// ── Locale ──────────────────────────────────────────────────────────────────────────────
// `blogUrl(slug, locale)` acepta el locale tal como lo da next-intl (`useLocale()` /
// `getLocale()`): `en` y `en-*` van al blog en inglés, cualquier otra cosa al castellano,
// que es el idioma por defecto del sitio y del portal.
//
// Sin React, sin Firebase, sin `"use server"`: lo importan componentes cliente, Server
// Components y los tests. Las strings visibles («Guía», «Guías para coaches») viven en
// `messages/{es,en}.json` bajo `blog.*` y las pinta `components/gc-fitness/blog-link.tsx`.

/** Origen del sitio público. Sin barra final. */
export const BLOG_SITE_ORIGIN = "https://goldencrowvs.com";

/**
 * Todos los slugs que el portal puede linkear. Los `coaches-*` son los posts para coaches;
 * los dos últimos son posts para clientes que el portal igual referencia (por ejemplo para
 * que el coach se los mande a un alumno).
 */
export const BLOG_SLUGS = [
  "coaches-empezar",
  "coaches-invitar-clientes",
  "coaches-asignar-rutinas",
  "coaches-biblioteca-y-generador",
  "coaches-habitos",
  "coaches-nutricion",
  "coaches-seguimiento",
  "coaches-chat",
  "coaches-cobros",
  "coaches-sesion-en-vivo",
  "coaches-desafios",
  "coaches-corvo-ia",
  "coaches-app-movil",
  "coaches-hoy-y-atencion",
  "coaches-precios",
  "entrenar-con-tu-coach",
  "plan-gratis-y-premium",
] as const;

export type BlogSlug = (typeof BLOG_SLUGS)[number];

/** Los dos idiomas del blog (los mismos del portal). */
export type BlogLocale = "es" | "en";

/**
 * Audiencias del índice del blog — mismos valores que `data-audience` en
 * `pocket-genes/src/components/blog/BlogIndexPage.astro`.
 */
export type BlogAudience = "usuarios" | "coaches" | "guias";

/** Prefijo de los posts para coaches (convención del README raíz → «Blog de Corvo»). */
export const COACH_SLUG_PREFIX = "coaches-";

export function isBlogSlug(value: string): value is BlogSlug {
  return (BLOG_SLUGS as readonly string[]).includes(value);
}

/** `en`, `en-US`, `EN` → `en`; todo lo demás → `es`. */
export function blogLocale(locale: string | null | undefined): BlogLocale {
  return /^en(-|_|$)/i.test((locale ?? "").trim()) ? "en" : "es";
}

function localePrefix(locale: string | null | undefined): string {
  return blogLocale(locale) === "en" ? "/en" : "";
}

/** `https://goldencrowvs.com/gc-fitness/blog/` o `.../en/gc-fitness/blog/`. */
function indexPath(locale: string | null | undefined): string {
  return `${BLOG_SITE_ORIGIN}${localePrefix(locale)}/gc-fitness/blog/`;
}

/**
 * URL pública de un post en el idioma del coach.
 *
 *   blogUrl("coaches-habitos", "es") → https://goldencrowvs.com/gc-fitness/blog/coaches-habitos/
 *   blogUrl("coaches-habitos", "en") → https://goldencrowvs.com/en/gc-fitness/blog/coaches-habitos/
 */
export function blogUrl(slug: BlogSlug, locale: string | null | undefined): string {
  return `${indexPath(locale)}${slug}/`;
}

/**
 * URL del índice del blog. Con `audience`, lleva el hash que el índice Astro usa para
 * dejar presionado el chip de esa audiencia al cargar (`#coaches`): el filtro es del lado
 * del cliente y el hash es lo que el script de `BlogIndexPage.astro` lee en
 * `location.hash` — no un query param.
 */
export function blogIndexUrl(
  locale: string | null | undefined,
  audience?: BlogAudience,
): string {
  return audience ? `${indexPath(locale)}#${audience}` : indexPath(locale);
}
