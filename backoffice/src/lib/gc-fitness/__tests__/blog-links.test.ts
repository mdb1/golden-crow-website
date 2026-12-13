// blog-links.test.ts — golden-crow-website#587.
//
// Dos cosas: que las URLs tengan la forma exacta que publica el sitio Astro (un slash de
// más o un prefijo de idioma mal puesto es un 404 en GitHub Pages, no un redirect), y que
// cada slug que el portal linkea exista como post en ESTE checkout — salvo los que
// `blog-links.pending.json` declara todavía no escritos (ver el JSDoc del módulo).

import fs from "node:fs";
import path from "node:path";

import {
  BLOG_SITE_ORIGIN,
  BLOG_SLUGS,
  COACH_SLUG_PREFIX,
  blogIndexUrl,
  blogLocale,
  blogUrl,
  isBlogSlug,
} from "../blog-links";
import pendingJson from "../blog-links.pending.json";

// backoffice/src/lib/gc-fitness/__tests__ → ../../../../ = backoffice → ../ = raíz del repo.
const REPO_ROOT = path.join(__dirname, "..", "..", "..", "..", "..");
const BLOG_CONTENT_DIR = path.join(REPO_ROOT, "pocket-genes", "src", "content", "blog");

const pending: string[] = pendingJson.pending;

describe("blogUrl", () => {
  it("castellano sin prefijo, inglés bajo /en/, siempre con barra final", () => {
    expect(blogUrl("coaches-habitos", "es")).toBe(
      "https://goldencrowvs.com/gc-fitness/blog/coaches-habitos/",
    );
    expect(blogUrl("coaches-habitos", "en")).toBe(
      "https://goldencrowvs.com/en/gc-fitness/blog/coaches-habitos/",
    );
  });

  it("acepta el locale tal como lo da next-intl y cae a castellano ante la duda", () => {
    expect(blogLocale("en")).toBe("en");
    expect(blogLocale("en-US")).toBe("en");
    expect(blogLocale("EN")).toBe("en");
    expect(blogLocale("es")).toBe("es");
    expect(blogLocale("es-AR")).toBe("es");
    expect(blogLocale("pt-BR")).toBe("es");
    expect(blogLocale("")).toBe("es");
    expect(blogLocale(undefined)).toBe("es");
    expect(blogLocale(null)).toBe("es");
    // «english» no es `en`: el prefijo exige separador o fin de string.
    expect(blogLocale("english")).toBe("es");
    expect(blogUrl("coaches-empezar", "en-GB")).toContain("/en/gc-fitness/blog/");
  });
});

describe("blogIndexUrl", () => {
  it("índice por idioma", () => {
    expect(blogIndexUrl("es")).toBe("https://goldencrowvs.com/gc-fitness/blog/");
    expect(blogIndexUrl("en")).toBe("https://goldencrowvs.com/en/gc-fitness/blog/");
  });

  it("con audiencia lleva el hash que lee BlogIndexPage.astro (no un query param)", () => {
    expect(blogIndexUrl("es", "coaches")).toBe(
      "https://goldencrowvs.com/gc-fitness/blog/#coaches",
    );
    expect(blogIndexUrl("en", "coaches")).toBe(
      "https://goldencrowvs.com/en/gc-fitness/blog/#coaches",
    );
    expect(blogIndexUrl("es", "usuarios")).toMatch(/#usuarios$/);
    expect(blogIndexUrl("es", "guias")).toMatch(/#guias$/);
  });

  it("el hash coincide con los data-audience del índice Astro", () => {
    // Si el índice cambia sus valores, este test tiene que cambiar con él.
    const astro = fs.readFileSync(
      path.join(REPO_ROOT, "pocket-genes", "src", "components", "blog", "BlogIndexPage.astro"),
      "utf8",
    );
    expect(astro).toContain("const AUDIENCES = ['usuarios', 'coaches', 'guias'];");
    expect(astro).toContain("location.hash");
  });
});

describe("BLOG_SLUGS", () => {
  it("son únicos, kebab-case en minúsculas y sin el idioma en el slug", () => {
    expect(new Set(BLOG_SLUGS).size).toBe(BLOG_SLUGS.length);
    for (const slug of BLOG_SLUGS) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(slug).not.toMatch(/\.(es|en)$/);
    }
  });

  it("los posts para coaches llevan el prefijo coaches-; los demás son los dos de clientes", () => {
    const clientSlugs = BLOG_SLUGS.filter((s) => !s.startsWith(COACH_SLUG_PREFIX));
    expect(clientSlugs).toEqual(["entrenar-con-tu-coach", "plan-gratis-y-premium"]);
  });

  it("isBlogSlug es la guarda de tipos de la lista", () => {
    expect(isBlogSlug("coaches-chat")).toBe(true);
    expect(isBlogSlug("coaches-chat/")).toBe(false);
    expect(isBlogSlug("")).toBe(false);
  });

  it("BLOG_SITE_ORIGIN es https y sin barra final", () => {
    expect(BLOG_SITE_ORIGIN).toMatch(/^https:\/\/[^/]+$/);
  });
});

describe("cada slug tiene su post es+en en pocket-genes/src/content/blog (o está en pending)", () => {
  it("el directorio de posts del sitio existe en este checkout", () => {
    // Si esto falla, el test corre fuera del monorepo (o la carpeta se movió): arreglá la
    // ruta arriba antes de tocar la lista.
    expect(fs.existsSync(BLOG_CONTENT_DIR)).toBe(true);
  });

  it("pending.json sólo nombra slugs de BLOG_SLUGS (un typo no puede permitir nada)", () => {
    const unknown = pending.filter((slug) => !isBlogSlug(slug));
    expect(unknown).toEqual([]);
    expect(new Set(pending).size).toBe(pending.length);
  });

  it("ningún slug fuera de pending está sin su .es.md y su .en.md", () => {
    const allowedMissing = new Set(pending);
    const missing: string[] = [];
    for (const slug of BLOG_SLUGS) {
      if (allowedMissing.has(slug)) continue;
      for (const locale of ["es", "en"] as const) {
        const file = path.join(BLOG_CONTENT_DIR, `${slug}.${locale}.md`);
        if (!fs.existsSync(file)) missing.push(path.relative(REPO_ROOT, file));
      }
    }
    // Un slug que falta y no está en blog-links.pending.json: o el post va en este PR, o el
    // slug se agrega al JSON a conciencia.
    expect(missing).toEqual([]);
  });

  it("un post a medias (un solo idioma) falla aunque esté en pending — los dos siempre", () => {
    const halfWritten: string[] = [];
    for (const slug of BLOG_SLUGS) {
      const es = fs.existsSync(path.join(BLOG_CONTENT_DIR, `${slug}.es.md`));
      const en = fs.existsSync(path.join(BLOG_CONTENT_DIR, `${slug}.en.md`));
      if (es !== en) halfWritten.push(`${slug} (${es ? "falta .en.md" : "falta .es.md"})`);
    }
    expect(halfWritten).toEqual([]);
  });
});
