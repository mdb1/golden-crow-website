# Sitio público (Astro)

```bash
npm ci
npm run dev        # http://localhost:4321
npm run build      # astro build + tests unitarios + tests sobre dist/ (lo mismo que corre el deploy)
npm run preview
```

Se despliega a GitHub Pages en cada push a `main` (`.github/workflows/deploy.yml`, Node 22).

## Formulario «Quiero Corvo para mis clientes» (#585)

`src/components/CoachLeadForm.astro`, en `/gc-fitness/precios/`, `/gc-fitness/coaches/` y sus
gemelos `/en/` (ancla `#quiero-corvo` / `#get-corvo`). Envía con `fetch` a
`POST https://fit.goldencrowvs.com/api/gc-fitness/public/coach-lead`, que crea el lead en el CRM
de coaches del backoffice y avisa por mail (contrato, guardas y env en `backoffice/README.md` →
«Public lead form»). Confirmación y error en línea, honeypot `website` oculto, sin JS de terceros.

- Copy es/en: `src/data/gcFitnessCoachLeadForm.ts`. Parte pura (payload, validación mínima,
  status → mensaje, endpoint): `src/utils/coachLeadForm.ts`, la misma que usa el `<script>`.
- Contra un backoffice local: `PUBLIC_CORVO_BACKOFFICE_URL=http://localhost:3001 npm run dev`
  (el backoffice acepta el origen `http://localhost:4321`). Sin la variable, `astro dev` envía a
  PRODUCCIÓN y crea un lead de verdad.
- Tests: `test/unit/coachLeadForm.test.ts` y el caso del formulario en `test/dist/pricing.test.mjs`.

## Blog de Corvo

Blog público de Corvo (golden-crow-website#581, épica #580): `/gc-fitness/blog/` y
`/en/gc-fitness/blog/`, sin login por construcción. Un post es un par de archivos markdown:

```
src/content/blog/<slug>.es.md
src/content/blog/<slug>.en.md
```

- `<slug>` en kebab-case ASCII, **idéntico en los dos idiomas**. El idioma sale del sufijo del
  archivo; la ruta es `/gc-fitness/blog/<slug>/` (es) y `/en/gc-fitness/blog/<slug>/` (en).
- Un post publicable (`draft: false`) **tiene que existir en los dos idiomas**: el test unitario
  falla si falta uno. Si igual un post queda en un solo idioma, el otro árbol genera un «espejo»
  con el cuerpo original, el aviso «Disponible en español / inglés», `noindex` y canonical al
  original — así el selector de idioma no da 404 — pero eso es una red, no el camino.
- Los borradores (`draft: true`) se ven en `astro dev` y **no existen** en el build de producción.

### Frontmatter (contrato — no renombrar campos)

El schema vive en `src/blog/schema.ts` y lo aplica `src/content.config.ts`:

| Campo | Tipo | Notas |
|-------|------|-------|
| `title` | string | |
| `description` | string ≤ 160 | Meta description, card y RSS. |
| `audience` | `usuarios` \| `coaches` \| `guias` | Badge, filtro del índice y qué CTA cierra el post. |
| `tags` | string[] | Chips `#tag` → `/gc-fitness/blog/tag/<tag-slug>/`. Puede ir vacío. |
| `publishedAt` | date | `2026-12-11`. Orden del índice (más nuevos primero). |
| `updatedAt` | date, opcional | Sólo se muestra si es posterior a `publishedAt`. |
| `faq` | `{ q, a }[]`, opcional | Bloque «Preguntas frecuentes» + JSON-LD `FAQPage`. |
| `related` | slug[], opcional | Relacionados explícitos; se completa con la misma audiencia hasta 3. |
| `appLinks` | string[], opcional | Desde dónde linkea la app a este post. Sólo informativo. |
| `showsExerciseGifs` | boolean, default `false` | `true` → crédito wger CC-BY-SA debajo del cuerpo. |
| `draft` | boolean, default `false` | |
| `heroImage` | ruta, opcional | Imagen de la card y de Open Graph. Si no, la primera captura del cuerpo que exista; si no, `/gc-fitness/og-image.png`. |

El cuerpo es markdown con secciones `##` (de ahí sale el índice «En este artículo»; un post
publicable necesita al menos una). CTA final según audiencia: badges de App Store / Google Play
para `usuarios` y `guias`; «Hablemos» (`/gc-fitness/coaches/#contacto`) + «Ver precios»
(`/gc-fitness/precios/`, `/en/gc-fitness/pricing/`) para `coaches`.

### Capturas

```markdown
![Pantalla de inicio en iPhone](/gc-fitness/blog/<slug>/01-inicio-ios-es.webp)
```

Convención del archivo: `public/gc-fitness/blog/<slug>/NN-<pantalla>-<ios|android|web|watch>-<es|en>.webp`,
con el `<slug>` y el idioma del post que la usa. El `alt` es obligatorio y se usa como pie de foto.

**Las capturas pueden llegar después que el texto** (#582). En el build, cada imagen bajo
`/gc-fitness/blog/` que no esté en `public/` se rinde como un placeholder neutro (caja punteada
con el alt y «Captura en camino» / «Screenshot coming soon») en vez de una imagen rota, y el
build imprime una línea de resumen: `[blog] N capturas pendientes en M post(s)`.

```bash
npm run blog:check             # valida el contrato de cada post y lista las capturas pendientes
npm run blog:check -- --strict # además sale con 1 si un post publicable tiene capturas pendientes
```

`blog:check` sale con 1 ante cualquier violación del contrato (nombre de archivo, frontmatter,
par es/en, ruta de captura fuera de convención). `--strict` queda para cuando el pipeline de
capturas esté completo; hoy no está en el build.

#### Del PNG crudo al webp: `scripts/blog-shots.mjs`

Nadie convierte capturas a mano. Los crudos van en una carpeta con una subcarpeta por post y el
**mismo nombre** que la imagen del post, en PNG (o JPG):

```
<dir-raw>/coaches-cobros/04-tablero-de-cobros-web-es.png   →   public/gc-fitness/blog/coaches-cobros/04-tablero-de-cobros-web-es.webp
```

```bash
node scripts/blog-shots.mjs --raw <dir-raw>                 # convierte todo lo que encuentre
node scripts/blog-shots.mjs --raw <dir-raw> --slug <slug>   # sólo un post
node scripts/blog-shots.mjs --raw <dir-raw> --dry-run       # dice qué convertiría, no escribe
node scripts/blog-shots.mjs --raw <dir-raw> --strict        # exit 1 si falta algún crudo
node scripts/blog-shots.mjs --credits                       # posts con showsExerciseGifs: true
```

Recorre las imágenes que referencian los posts (cuerpo + `heroImage`, borradores incluidos), y por
cada una que tenga crudo: webp calidad 82, ancho máximo **1200 px** si es de teléfono
(`-ios-` / `-android-`) y **1600 px** si es `-web-` o `-watch-` (nunca agranda). Imprime cuántas
convirtió y cuántas faltan por plataforma. Una captura que ya está en `public/` y no tiene crudo se
deja como está, así que se puede correr por tandas (primero las del panel, después las del
teléfono). `--credits` es sólo un recordatorio: el crédito wger CC BY-SA lo rinde el layout con
`showsExerciseGifs: true`. Test: `test/unit/blogShots.test.ts`.

#### De dónde salen los crudos

- **Teléfono y reloj (`-ios-`, `-android-`, `-watch-`)**: el harness de marketing de gc-fitness
  (`scripts/marketing-capture.sh`, `GC_MKT_LANG=es|en`), que deja los PNG bajo
  `marketing/capturas/raw/blog/<slug>/` de ese repo → `node scripts/blog-shots.mjs --raw
  <gc-fitness>/marketing/capturas/raw/blog`.
- **Panel web (`-web-`)**: `backoffice/scripts/blog-shots/run.sh <dir-raw>` de este repo — el
  portal de coaches con `next dev` contra los emuladores y el mismo fixture de marketing, una
  captura por imagen del post, en es y en (ver `backoffice/README.md` → «Capturas del blog»).
  También saca la calculadora de `/gc-fitness/precios/` de este sitio.

Nunca desde una cuenta real ni con datos inventados en el navegador: lo que muestra la captura
existe en el fixture (y si una pantalla necesita un estado que el fixture no tiene, se agrega al
seed o la captura queda pendiente).

### Dónde está cada cosa

- `src/blog/schema.ts` — contrato (zod, vía `astro/zod` para poder importarlo desde Node).
- `src/blog/lib.ts` — rutas, ids, imágenes, placeholders (puro, testeado en `test/unit/blog.test.ts`).
- `src/blog/posts.ts` / `routes.ts` — lectura de la colección, `getStaticPaths`, RSS.
- `src/blog/audit.ts` — la auditoría que comparten el test unitario y `scripts/blog-check.mjs`.
- `src/blog/integration.mjs` — aviso de capturas pendientes al final del build + filtro del sitemap.
- `src/components/blog/*` — `BlogShell` (cascarón), `BlogIndexPage`, `BlogPostPage`, `BlogCard`,
  `BlogCta`, `BlogTeaser` (los 3 últimos posts en `/gc-fitness` y `/gc-fitness/coaches`).
- `src/pages/gc-fitness/blog/*` y `src/pages/en/gc-fitness/blog/*` — envoltorios de una línea por idioma:
  índice, `[slug]`, `tag/[tag]`, `rss.xml`.
- Sitemap: `@astrojs/sitemap` genera `sitemap-index.xml` en la raíz para TODO el sitio (fuera los
  redirects `noindex` de `/gc-fitness/start` y los espejos de posts sin traducción).
- Tests: `test/unit/blog.test.ts` (contrato de cada post + helpers) y `test/dist/blog.test.mjs`
  (sobre `dist/`: índices, RSS, sitemap, nav, JSON-LD `BlogPosting`/`FAQPage`, CTA, placeholders,
  links internos). Pasan con cero posts y son estrictos con cada post que haya.

## Regla: cada feature lleva su post

Las capturas salen de `scripts/blog-shots.mjs --raw <dir-raw>` (#582) sobre los PNG de
`gc-fitness/scripts/marketing-capture.sh` y de `backoffice/scripts/blog-shots/run.sh`. La regla «cada feature lleva su post», el contrato de
frontmatter y la convención de slugs están en el `README.md` raíz → "Blog de Corvo".
