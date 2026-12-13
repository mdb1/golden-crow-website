# Golden Crow Website

Monorepo containing the Golden Crow marketing site, backoffice admin dashboard, public OpenAPI route layer, and internal backend SDK.

## Live URLs

| App | URL |
|-----|-----|
| Website | https://goldencrowvs.com |
| Backoffice | https://golden-crow-backoffice.vercel.app |
| SDK | https://golden-crow-sdk.vercel.app/health |
| Public OpenAPI | https://golden-crow-backoffice.vercel.app/open-api/openapi.json |

## Project Structure

```
golden-crow-website/
├── pocket-genes/      # Astro static marketing site (GitHub Pages)
├── backoffice/        # Next.js 16 admin dashboard and /open-api routes (Vercel)
├── goldencrow-sdk/    # Internal Fastify service wrapping Firebase Admin (Vercel)
└── .github/workflows/ # CI/CD for GitHub Pages
```

## Prerequisites

- Node.js 18+
- npm

## Local Development

Run the services you need in separate terminals:

```bash
# Terminal 1 — SDK (must start first)
cd goldencrow-sdk
npm install
npm run dev
# Runs on http://localhost:3000

# Terminal 2 — Backoffice and public /open-api routes
cd backoffice
npm install
npm run dev
# Runs on http://localhost:3001

# Terminal 3 — Website (optional)
cd pocket-genes
npm install
npm run dev
# Runs on http://localhost:4321
```

## Environment Variables

### goldencrow-sdk/.env

| Variable | Value |
|----------|-------|
| `FIREBASE_ADMIN_PROJECT_ID` | `goldencrow-pocketgenes` |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | `firebase-adminsdk-fbsvc@goldencrow-pocketgenes.iam.gserviceaccount.com` |
| `FIREBASE_ADMIN_PRIVATE_KEY` | Firebase service account private key |
| `FIREBASE_WEB_API_KEY` | `AIzaSyCTiL_RwICvnngYEqE721_MwVmDqGyYZ64` |
| `TEAM_ALLOWLIST` | Comma-separated admin emails |
| `PORT` | `3000` (local) |
| `NODE_ENV` | `development` (local) / `production` (Vercel) |
| `BACKOFFICE_ORIGIN` | `http://localhost:3001` (local) / `https://golden-crow-backoffice.vercel.app` (Vercel) |

### backoffice/.env.local

| Variable | Value |
|----------|-------|
| `NEXTAUTH_URL` | `http://localhost:3001` (local) / `https://golden-crow-backoffice.vercel.app` (Vercel) |
| `NEXTAUTH_SECRET` | Generate with `openssl rand -base64 32` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `AIzaSyCTiL_RwICvnngYEqE721_MwVmDqGyYZ64` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `goldencrow-pocketgenes.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `goldencrow-pocketgenes` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `goldencrow-pocketgenes.firebasestorage.app` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `355295584619` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `1:355295584619:web:1b3eb5bd34a4cc03da6c2e` |
| `NEXT_PUBLIC_SDK_URL` | `http://localhost:3000` (local) / `https://golden-crow-sdk.vercel.app` (Vercel, no trailing slash) |
| `GOLDENCROW_SDK_URL` | `http://localhost:3000` (local) / `https://golden-crow-sdk.vercel.app` (Vercel, no trailing slash) |

Copy from the `.env.example` / `.env.local.example` files and fill in the values.

## Deployment

### Website (pocket-genes)
Deployed automatically to **GitHub Pages** on push to `main` via `.github/workflows/deploy.yml`.
The public Corvo blog (`/gc-fitness/blog/`) lives here too — how to add a post, the frontmatter
contract and the screenshot convention are in `pocket-genes/README.md` → «Blog de Corvo».

### Backoffice & SDK
Deployed on **Vercel** as separate projects from the same repo:
- Backoffice: root directory set to `backoffice`; serves both dashboard pages and public `/open-api/*` routes
- SDK: root directory set to `goldencrow-sdk`

Set the environment variables listed above in each Vercel project's settings. Make sure service URLs have **no trailing slash**.

### Firebase Setup
Add `golden-crow-backoffice.vercel.app` and `golden-crow-sdk.vercel.app` to Firebase Console > Authentication > Settings > Authorized domains.

## Blog de Corvo

El blog público de Corvo (GC Fitness) vive en el sitio Astro `pocket-genes/` y se publica con él
en GitHub Pages: `https://goldencrowvs.com/gc-fitness/blog/<slug>/` y, en inglés,
`https://goldencrowvs.com/en/gc-fitness/blog/<slug>/` (épica #580; gemela en gc-fitness #1808).
Es la **documentación viva y el material de venta para coaches**: una feature sin post es
invisible.

### La regla (MANDATORIO)

**Todo PR que agrega o cambia algo visible para usuarios o coaches** — apps, reloj o portal de
coaches (`backoffice/`, rutas `/gc-fitness/*`) — **agrega o actualiza el post** (es+en, con
capturas reales de ese build) y, si la pantalla tiene post, el link hacia él: en el portal vía
`lib/gc-fitness/blog-links.ts` (#587), en las apps vía el gemelo `BlogLink` (gc-fitness #1809), en
las DOS plataformas. El post es un entregable del PR, listado en la plantilla
(`.github/PULL_REQUEST_TEMPLATE.md`) como los tests: link al post o «no aplica porque…». Las notas
de versión de las tiendas pueden linkear el post.

### El contrato

| Qué | Dónde |
|-----|-------|
| Post | `pocket-genes/src/content/blog/<slug>.es.md` + `<slug>.en.md` — los dos siempre, **mismo slug** |
| Imágenes | `pocket-genes/public/gc-fitness/blog/<slug>/NN-<pantalla>-<ios\|android\|web\|watch>-<es\|en>.webp` |
| Frontmatter | `title`, `description`, `audience` (`usuarios` \| `coaches` \| `guias`), `tags`, `publishedAt`, `updatedAt`, `faq[{q,a}]`, `related[]`, `appLinks[]`, `showsExerciseGifs`, `draft`, `heroImage` |
| Validación | `npm run blog:check -- --strict` (cwd `pocket-genes/`): frontmatter, pares es/en e imágenes referidas existentes; corre en el build |

**Slugs:** kebab-case en castellano, estables, iguales en los dos idiomas (el idioma va en la URL,
no en el slug); los posts para coaches llevan prefijo `coaches-`. El slug es el ID que comparten
el portal (`blog-links.ts`) y las apps (`BlogLink` + `twin-vectors/blog-links-vectors.json`,
`scripts/check-blog-slugs.py --website <este checkout>` en gc-fitness): **renombrar un slug es
tocar los tres lugares en la misma tanda**, nunca sólo el `.md`.

**Capturas (#582):** se generan con harnesses sobre el fixture de marketing, nunca a mano desde
una cuenta real. Las de teléfono y reloj, con `scripts/marketing-capture.sh` de gc-fitness
(`GC_MKT_LANG=es` y `=en`, ver `marketing/README.md` de ese repo); las del panel web (`-web-`), con
`backoffice/scripts/blog-shots/run.sh <dir-raw>` de este repo (portal en `next dev` contra
emuladores, es+en, 1440×900; receta en `backoffice/README.md` → «Capturas del blog»). Después
`node pocket-genes/scripts/blog-shots.mjs --raw <dir-raw>` (cwd `pocket-genes/`: `node
scripts/blog-shots.mjs …`) convierte cada PNG `<dir-raw>/<slug>/<nombre>.png` en el webp que el
post referencia (ver `pocket-genes/README.md` → «Del PNG crudo al webp»). Fixture de marketing
(datos realistas, sin «Test»), hora 9:41, modo claro. Si el post muestra GIFs de ejercicios, `showsExerciseGifs: true`
agrega el crédito wger CC-BY-SA. Una feature que cambió **actualiza** su post (`updatedAt`,
capturas nuevas); no se duplica.
