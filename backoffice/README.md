# PocketGenes Backoffice

Next.js admin interface for the PocketGenes platform. Requires GoldenCrow SDK running as a backend.

## Prerequisites

- Node.js 20+
- GoldenCrow SDK running (see `goldencrow-sdk/README.md`)
- Firebase project (same project as the SDK)

## Environment Variables

Create `backoffice/.env.local` with the following variables:

| Variable | Description |
|----------|-------------|
| `GOLDENCROW_SDK_URL` | SDK base URL for server-side requests (e.g. `http://localhost:3000`) |
| `NEXT_PUBLIC_SDK_URL` | SDK base URL for client-side requests (e.g. `http://localhost:3000`) |
| `NEXTAUTH_SECRET` | Root secret of the Pocket Genes session cookie (the name is historical — next-auth is gone since #470; renaming it signs everyone out). Generate with: `openssl rand -base64 32` |
| `NEXTAUTH_URL` | No longer read by the backoffice since #470 (was next-auth's base URL). Harmless to keep. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase auth domain (e.g. `project-id.firebaseapp.com`) |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket (e.g. `project-id.appspot.com`) |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase app ID |

### Getting Firebase Web Config

1. Go to [Firebase Console](https://console.firebase.google.com) → your project
2. Project Settings → Your apps → Web app
3. Copy the config object values into the env vars above

## Running Locally

Run both services:

```bash
# Terminal 1 — GoldenCrow SDK (port 3000)
cd goldencrow-sdk
npm install
npm run dev

# Terminal 2 — Backoffice (port 3001)
cd backoffice
npm install
npm run dev
# Open http://localhost:3001
```

## Tests

```bash
cd backoffice
npx jest                       # everything (~11s)
npx jest habits-client-list    # one file — the arg is a PATH pattern, not a test name
npx jest -t "drops a recurrence"   # one test, by name
npm run test:gc-fitness        # only the gc-fitness surface (--testPathPatterns=gc-fitness)
```

Nothing to install and nothing to start: no emulator, no dev server, no
Firebase credentials. Every test either exercises a pure module or mounts a
component with React Testing Library, and everything that would touch Firebase
is mocked at the module boundary.

### Vercel runs this suite — a red test cannot reach production (#451)

**`npm run build` is the gate**, because it is the one thing that runs on every
production deploy without anyone remembering to: Vercel runs it for every push
to `main` that touches `backoffice/`, and a failing build never replaces the
running deploy — production stays on the last green build. CI stays off by
design. Previews are NOT built (`scripts/vercel-ignore-build.sh`), so a PR —
Dependabot's included — shows no test result: run `npm run build` before
merging, or the red shows up as a failed production deploy instead. The build is:

1. `scripts/check-server-deps.mjs` — server packages load without require(esm).
2. `next build` — includes the type check and the `"use server"` rules Jest can't see.
3. `scripts/smoke-start.mjs` — `next start` **with require(esm) off (the Vercel
   runtime mode)**, then the requests of a sign-in on both surfaces: Pocket
   Genes `/login`, `/api/auth/*` (session `{}`, login 400/403, old-tab csrf),
   dashboard/portal redirects incl. a forged cookie; Corvo `/gc-fitness/login`,
   `/api/gc-fitness/login` with a bad token → 403 (firebase-admin loaded),
   dashboard redirect; the public coach-lead form (empty body → 400, not 307;
   preflight → 204, #585); the Open API upload without a token → 401; and no
   `ERR_REQUIRE_ESM` in the log. Proven against the 2026-10-15 outage: with
   firebase-admin 14 installed it fails 3 checks. ~1 s, needs `.env.local`.
4. `scripts/test-gate.mjs` — Jest, **sized to the change** (#451). The full
   suite is ~10 of the ~11 min a Vercel build takes, so on Vercel it runs:
   - **full** when dependencies, Jest/TS/Next config, `src/lib/test-utils`,
     type declarations or the gate itself changed; when there's no known
     last-green commit; once a week; or with `TEST_GATE=full` in the env;
   - **related** otherwise: `jest --findRelatedTests <changed files>` (every
     test that imports them, transitively) **plus every test that reads the
     filesystem or spawns processes** (the contract, no-inline-actions and i18n
     scans — the import graph can't link them to a change). ~30 s for a typical
     change;
   - **skip** when only inert files changed (docs, backups, the version bump).

   The diff base is the last commit that **passed** on Vercel, kept in
   `.next/cache/gc-test-gate.json` (Vercel restores the build cache only from a
   successful deployment), so a cancelled or failed deploy can't hide changes.
   Proven by mutation: breaking `parseDecimalInput` fails 7 suites, 5 of them
   components that import it indirectly. **Local `npm run build` always runs
   the full suite**; `TEST_GATE=related` tries the Vercel plan locally. The
   build uses `--testTimeout=30000` (Vercel's 2-core builder timed out a test
   at the default 5 s, #455); `npx jest` locally keeps 5 s.

`npm run build:app` is steps 1–2 alone (what `check-deploy-skew.sh` needs);
`npm run smoke` is step 3 against an existing build.

Consequences: a test that only fails on some days or some machines blocks
every deploy, so a flaky test is a production incident — fix it, don't retry
it. Fixtures must not depend on today's date: on 2026-10-16 the CRM suites'
fixed quota timestamps expired at 07:00Z and turned 72 tests red with no code
change; pin `Date` (see `partnership-crm-workbench.test.tsx`) instead.

**Rule: fixtures never depend on today.** Either pin `Date` to the fixture's
day (`jest.useFakeTimers({ now, doNotFake: [...timers] })`, as the CRM suites
do) or derive every fixture date from `Date.now()`. The time-bomb detector
checks it:

```bash
npm run test:time-travel                      # whole suite, ~5 runs
npm run test:time-travel -- src/components/god-mode   # extra args go to jest
NODE_ENV=test TEST_CLOCK_SHIFT_DAYS=40 npx jest <file>  # one file, one shift
```

It runs the suite unshifted and then with `Date` moved +1, +40, +400 and −1
days (`TEST_CLOCK_SHIFT_DAYS`, handled in `jest.setup.ts`: only `Date` is
faked, timers stay real, and a test's own `jest.useFakeTimers` /
`setSystemTime` wins), and lists the tests that fail **only** when shifted —
each one is a deploy that will break by itself on some future day. It is not
part of `build`; run it when you add date-dependent tests or fixtures.

The gate is wider than this package: `firestore.rules` and several algorithms
are shared with the iOS and Android apps, so a change here can break them and
vice versa. The four suites and when to run them are in the repo-root
`CLAUDE.md` → "Test gate before push". When in doubt, run all four.

### Two rules this suite cannot infer for you (#1104)

Both of these shipped green and broke in a coach's hands. They are cheap to
follow and expensive to rediscover.

**1. A coach-facing Server Action RETURNS its failure. It never throws one.**

Next.js redacts every error thrown out of a Server Action in a *production*
build: the browser receives an opaque `Error` whose message is literally
`Minified React error #441`. So this — which looks like careful handling —

```ts
try { await createExercise(values) }
catch (err) { setError(err.message) }   // ← "Minified React error #441" in prod
```

showed a coach a React error code after they pasted an image into a URL field.
It is invisible here and in `next dev`, because in both of those the message
survives; only a production build strips it.

Return `ActionResult` from `src/lib/gc-fitness/action-result.ts` instead, and
branch on `result.ok` at the call site. `exercise-server-actions.ts` is the
worked example: the policy checks stay throw-based in private `*Impl`
functions, and the exported wrapper is the only thing the browser can call.
The property is asserted directly in
`__tests__/exercise-server-actions.test.ts` → "#1104 — coach-facing exercise
actions RETURN failures".

**2. Nothing on the coach portal reads Firestore with the browser SDK.**

The portal has two unrelated credentials: the `GcFitnessAuthToken` cookie
(verified server-side, what actually lets the coach in) and a Firebase-Auth
session the browser SDK keeps in IndexedDB. Privacy browsers break the second
and leave the first alone — Brave on mobile, Safari ITP, any private window —
so `auth.currentUser` is `null` while the coach is, by every visible sign,
signed in. The page renders, the nav works, every other list loads, and the one
surface using the browser SDK returns `permission-denied` against
`allow read: if isSignedIn()`.

That is precisely how the exercise library broke: it was the last list still
reading client-side, and it was the only one that failed. Reads go through a
Server Action (`exercise-list-actions.ts` is the pattern).
`__tests__/no-browser-firestore-reads.test.ts` enforces it and explains the
escape hatch if a live listener ever earns its place.

### Writing a UI test

The harness is already installed — RTL 16, `user-event` 14, `jest-dom`, jsdom —
and `jest.setup.ts` polyfills what radix/shadcn need (`ResizeObserver`,
`scrollIntoView`, `matchMedia`, pointer capture). Adding a component test is
writing a file, not a project. Existing ones worth copying:
`src/components/gc-fitness/__tests__/` and
`src/app/gc-fitness/habits/__tests__/`.

**1. The jsdom docblock, as the first three lines.** The config default is
`testEnvironment: "node"`; without this, RTL dies with
`ReferenceError: document is not defined`.

```tsx
/**
 * @jest-environment jsdom
 */
```

**2. Mock the Server Action and `sonner`.** Any `*-actions` module imports
`firebase-admin`, which drags in Node-only deps and throws at import time under
jsdom — it MUST be mocked, whether or not your test calls it. Mocking `toast`
is how you tell "it saved" apart from "it refused".

```tsx
const mockAssignTemplate = jest.fn();
jest.mock("@/lib/gc-fitness/workout-assignment-actions", () => ({
  assignTemplate: (...args: unknown[]) => mockAssignTemplate(...args),
}));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
```

The import can reach you INDIRECTLY, and then the failure looks like nothing
you wrote. `firebase-admin` depends on `jose`, which is ESM-only, so the suite
dies at import with `SyntaxError: Unexpected token 'export'` and **zero tests
run** — including via a shared UI helper: `exercise-multi-add-dialog` imports
`ChipRow` from `exercise-picker-popover`, which imports `use-favorites`, which
imports `favorites-actions`, which imports `firebase-admin`. If a suite reports
`Tests: 0 total`, read the stack for the transitive import and mock the nearest
hook (`@/lib/gc-fitness/use-favorites` in that case), not the leaf.

**3. Translations need no provider.** `next-intl` is ESM-only at its public
entrypoint, so `jest.config.js` maps it to `src/lib/test-utils/next-intl-stub.tsx`
for every test. The stub resolves keys against the real **EN** catalog
(`messages/en.json`), `useLocale()` returns `"en"`, and `NextIntlClientProvider`
is a pass-through you don't need to render. So assert on the English strings the
catalog actually contains — and read them from `messages/en.json` rather than
guessing. (Some `aria-label`s are hardcoded Spanish in the components; those
stay Spanish.)

**4. Assert the PAYLOAD, not the pixels.** The question a UI test answers is
"does this component build the right object and hand it to the right action?" —
not "what does it look like". The rendered screen is usually driven by the same
in-memory state that produced the write, so a screen assertion can pass with the
wire shape wrong.

```tsx
await user.click(screen.getByRole("button", { name: "Assign" }));
await waitFor(() => expect(mockAssignTemplate).toHaveBeenCalled());
expect(mockAssignTemplate.mock.calls[0][0]).toMatchObject({ scope: "one" });
```

Two payload rules that bite specifically here: an omitted key must be **absent**,
not `undefined` (the backoffice's Firestore handle has no
`ignoreUndefinedProperties`, so `undefined` throws at write time) — assert with
`expect("key" in payload).toBe(false)`. And an empty string is a real value:
optional text fields must go out as `undefined`, never `""`.

The exception is a purely presentational component (e.g.
`workout-log-detail-view.tsx`), which writes nothing — there the screen IS the
contract.

**5. Mock the child, assert the props that cross the boundary.** For a component
that is mostly a shell, this is far cheaper than mounting the whole tree and it
tests exactly what the shell decides. Give the stub a button that fires the
callback:

```tsx
jest.mock("@/components/gc-fitness/schedule/move-assignment-dialog", () => ({
  MoveAssignmentDialog: (props: {
    chip: { id: string };
    onConfirm: (scope: string) => void;
  }) => (
    <div data-testid="move-dialog">
      <span data-testid="move-dialog-chip">{props.chip.id}</span>
      <button onClick={() => props.onConfirm("all")}>scope-all</button>
    </div>
  ),
}));
```

**6. Never use today's date in a fixture.** Several components fall back to
`todayCivil()`; a fixture pinned to today sits exactly on the boundary being
tested and the assertion cannot fail. Compute offsets instead
(`civilOffset(-1)`, `civilOffset(30)`). The one legitimate exception is a fixed
instant used to test timezone conversion itself.

### Verify by mutation

**A test that passes on the first run has proven nothing until you have seen it
fail.** For each assertion that matters: break the invariant in the SOURCE by
hand, confirm the red, revert. Put the results in the PR as a table.

```bash
# 1. break it — remove the same-day guard in month-calendar.tsx:
#      if (chip.scheduledFor === targetDay) return;
npx jest month-calendar-drag-move     # expect RED
git checkout src/components/gc-fitness/schedule/month-calendar.tsx
npx jest month-calendar-drag-move     # green again
git diff --stat                       # must be empty before committing
```

**If a mutation comes back GREEN, find out why before touching the test.** Every
single time so far it has been one of these, and only one was a weak assertion:

- **The test asserted too loosely.** `toHaveTextContent("-")` is satisfied by
  `"-300s"`, so admitting negative rest gaps stayed green. Read the exact cell.
- **The assertion ran before the effect.** React Query's `mutate()` does not call
  the mutation function synchronously, so `expect(action).not.toHaveBeenCalled()`
  right after a click passes no matter what. Flush first:
  `await act(async () => { await new Promise((r) => setTimeout(r, 0)); })`.
- **The mutation didn't apply where you thought.** The logic was duplicated (a
  preview copy and a submit copy of the same `.sort()`), or a `s///` without
  `/g` hit only one of them. Check the occurrence count.
- **The code is dead.** Two mechanisms implementing one contract, and the one
  you mutated isn't the one that runs (e.g. a collapsed bilingual field already
  mirrors on every keystroke, so the mirror at save time is unreachable from
  that path). Assert the CONTRACT, and cover EACH mechanism through the one path
  where it is the only thing running — then both bite their own mutation.
- **The fixture couldn't tell the two behaviors apart.** An exercise with a
  single muscle group makes `.some()` and `.every()` agree; a row that is both
  `source: "wger"` AND library-tagged can't distinguish a check on one from a
  check on the other. Widen the fixture, not the assertion.
- **The invariant you assumed isn't real.** Moving the exercise-library dedupe
  from before the filters to after `searchExercises` keeps every test green,
  because with real twins (same name, same fields) filtering and searching are
  per-row predicates. Say so in the header instead of asserting an ordering the
  code doesn't actually depend on.
- **The mutation was malformed** and changed nothing (appending a `void 0`,
  adding a second redundant call). `Tests: 0 total` or an unchanged count is the
  tell — re-read the diff you applied before drawing a conclusion.
  In particular `if (false)`, deleting a function name from a call, or dropping
  a null-guard the types depend on all fail to COMPILE, and ts-jest then reports
  `Tests: 0 total` — which looks exactly like green if you only read the exit
  code. Always read the `Tests:` line, never the exit status alone.
- **The fixture made the two branches the same value.** Snapping to "the newest
  photo" cannot be told from "leave it alone" when the fixture already starts on
  the newest one; seeding URL params with exactly the defaults proves nothing
  about whether the params are read at all. Start from a value the correct
  behavior has to CHANGE.
- **The assertion was weaker than the invariant.** "The two timezones produce
  different headings" holds with the timezone bug in place too — a wrong civil
  day still produces *some* heading. Assert the exact label.
- **The value comes from somewhere else.** A ternary that duplicates one its
  caller already applied (the generator repeating `metric === "time" ? 0 : reps`
  from the engine) can never differ. That is a finding for the dead-code issue,
  not a test to strengthen.

### Query traps that have already cost time

- A bare `/Editar/` also matches "Editar recurrencia" — anchor the regex
  (`/^Editar$/`).
- Dialog titles and bodies often render the same text → `findAllByText`, not
  `findByText`.
- Numeric inputs with `inputMode` expose `role="textbox"`, **not**
  `spinbutton`.
- A shadcn `Select`/combobox trigger does NOT take its placeholder as its
  accessible name — match on `textContent`.
- With two `role="combobox"` elements, never index blindly; identify which is
  which.
- `window.location` cannot be stubbed in this jsdom — not via `defineProperty`,
  not via the `delete` trick, not via `spyOn`.
- The next-intl stub caches `t` per namespace on purpose. If you see
  *Maximum update depth exceeded*, look for another hook in your test returning
  a fresh reference each render before blaming the component.
- **Custom pill groups are not buttons.** The trend-range selector and the
  metric switcher are `role="tab"` inside a `role="tablist"`; the muscle-group
  chips are `role="checkbox"`. `getByRole("button", …)` misses all of them.
- **RTL's string matcher compares the ELEMENT's whole text.** A label that
  shares its `<p>` with a value (`Latest: 80 kg · 3 sessions`) is NOT findable
  with `getByText("Latest:")` — scan for the element and read the child, or use
  a function matcher.
- **`textContent` runs adjacent nodes together.** A note followed by its date
  reads as `Nota 112026-08-01`, so a loose `/Nota \d+/` matches across the
  boundary. Bracket or otherwise delimit fixture markers.
- The next-intl stub does **not** implement ICU plurals. A catalog entry like
  `{count, plural, one {# session} other {# sessions}}` renders verbatim —
  never assert on those strings.
- **`toHaveTextContent` is a SUBSTRING match.** `toHaveTextContent("assign-1")`
  passes on `"workout:assign-1"`, so the wrong-id bug survives the assertion
  (this is the same shape as the earlier `toHaveTextContent("-")` matching
  `"-300s"`). Anchor with a regex — `/^assign-1$/`.
- **A `<label>` next to an input is not associated with it.** Several forms
  (the generator's assign modal, among others) render the label as a sibling
  with no `htmlFor` and no wrapping, so `getByLabelText` finds nothing. Address
  those by `input[type=date|time|number]` and note it in the header.
- **`key` never reaches props.** React consumes it, so a remount cannot be
  asserted from a props spy. Count mounts with a `useEffect(() => …, [])`
  inside the stubbed child.
- **Two elements can share an accessible name across roles.** The "Back" muscle
  chip and the "Back" nav button coexist on the generator's step 2. Filter on a
  discriminating attribute (the chips are the only ones with `aria-pressed`).
- **A day number rendered as `"YYYY-MM-DD".slice(8, 10)` is ZERO-PADDED.**
  `getByText("9")` finds nothing; the cell says `"09"`.
- **Controls disabled during a `useTransition` swallow the next interaction.**
  A second filter pick, or a "Load more" whose label flips to "Loading…", fails
  as a MISSING ELEMENT rather than as a wrong assertion. Wait for the control to
  come back (`findByRole`, or `waitFor(() => expect(el).toBeEnabled())`).

### jsdom gaps that look like component bugs

Each of these throws INSIDE the component, so the test fails on a missing
button rather than on its own assertion:

- **`URL.createObjectURL` / `revokeObjectURL` don't exist.** Any staged-file
  preview calls them synchronously. Shim both in a `beforeAll`.
- **`Element.prototype.scrollTo` doesn't exist**, and there is no layout. Any
  auto-scroll-to-bottom (the chat thread) dies on mount.
- **Recharts renders nothing measurable** — no layout means width/height are
  `-1` and the chart body never mounts. Assert the chart's data through a text
  readout computed from the same array the chart receives, and say so in the
  header.
- **`rerender()` with the SAME element object is a no-op** — React bails out on
  referential identity, so an effect you expect to re-run never does. Build the
  element fresh each time.
- **`mockReturnValue` hands back one stable object**, so a `useMemo` over it
  never recomputes and its dependent effects never re-run. Use
  `mockImplementation` when the test is about what happens on a re-fetch.
- **`<canvas>.getContext("2d")` returns null** (the `canvas` npm package is not
  installed), so any export-to-image path bails on its own first guard. Scope
  the test to the state the export reads instead of the painting.
- **Components that capture `new Date()` at mount need the clock pinned.**
  Today/Yesterday/Overdue headings are decided against the wall clock, so a
  suite run near local midnight silently regroups every fixture. Use
  `jest.useFakeTimers({ now })` and wire user-event with
  `userEvent.setup({ advanceTimers: jest.advanceTimersByTime })`, or clicks stop
  working while the fake timers are installed.

### What does NOT exist: browser E2E

There is **no Playwright and no Cypress**, and the backoffice has **no emulator
plumbing** — no `FIRESTORE_EMULATOR_HOST`, no `connectFirestoreEmulator`. It
talks to real Firebase through the Admin SDK. Don't assume a real browser is
covering anything; nothing in this repo runs one.

Standing one up would mean emulator plumbing for both SDKs (client + Admin),
minting a `next-firebase-auth-edge` session cookie, and seeding fixtures —
roughly what the mobile UI-test harness (#609) cost. Worth doing eventually; not
worth blocking regression coverage on, since these tests run in the gate that
already protects production.

The one exception is the blog screenshot harness below: it does run a real
browser against `next dev` + emulators, but it captures images, it asserts
nothing, and it is not part of any gate.

### Capturas del blog (#582) — `scripts/blog-shots/`

Las 50 imágenes `-web-` de los posts del blog de Corvo (`pocket-genes/src/content/blog/`) salen de
acá, en es y en, a 1440×900 en tema claro:

```bash
cd scripts/blog-shots && npm install          # una vez: playwright-core, paquete APARTE
cd ../.. && scripts/blog-shots/run.sh <dir-raw>            # es + en
scripts/blog-shots/run.sh <dir-raw> es --only coaches-cobros   # un post / una captura, un idioma
cd ../pocket-genes && node scripts/blog-shots.mjs --raw <dir-raw>   # PNG → webp en public/
```

Qué hace `run.sh`:

1. **Emuladores propios** (Auth 19099, Firestore 18080, Storage 19199, hub 14400): no pisa a
   `scripts/ui-tests.sh` ni `marketing-capture.sh` de gc-fitness, que usan 8080/9099/9199. Si un
   puerto está ocupado, sale; no mata nada. `BLOG_SHOTS_*_PORT` para moverlos. Corre con un
   `TMPDIR` propio: el emulador de Storage guarda los blobs ahí y otro emulador que se apaga los
   borra (`ENOENT … storage/blobs` y se cae).
2. **Fixture**: por idioma, vacía los emuladores y corre `seed-marketing.mjs` de gc-fitness
   (`GC_MKT_COACH=1 GC_MKT_LANG=<idioma>`; el checkout hermano, o `GC_FITNESS_REPO=<ruta>`) y
   encima `seed-blog.mjs`, con lo que sólo el panel necesita: 12 clientes, planes y 12 meses de
   cobros, dos desafíos, el resumen IA de la semana de Martina, respuestas rápidas, etiquetas,
   una rutina con superserie, opciones en las comidas y una fase de nutrición anterior. También
   pasa los 12 ejercicios del fixture a `source: "wger"`: el catálogo compartido del panel
   (`listExercisesForViewer`) sólo lee `wger` / `free-exercise-db`, y con `marketing-seed` el
   editor de rutinas muestra todos los ejercicios vacíos.
3. **`next dev` contra los emuladores** (:3417), con una cuenta de servicio DESCARTABLE generada
   en el momento: si algún camino esquivara el emulador, falla contra Google en vez de tocar
   producción. Firebase Admin y `next-firebase-auth-edge` respetan `FIRESTORE_EMULATOR_HOST` /
   `FIREBASE_AUTH_EMULATOR_HOST` solos; el portal no usa Firestore del lado del cliente. Borra
   `.next/cache` y `.next/dev/cache` antes: el catálogo de ejercicios va por `unstable_cache`, que
   `next dev` persiste en disco, y una corrida vieja deja el editor de rutinas sin ejercicios.
4. **Sesión**: `lib.mjs` le pone una contraseña de fixture al coach en el emulador de Auth, pide
   un ID token y hace `POST /api/gc-fitness/login` con `Authorization: Bearer` — el mismo camino
   que el botón de Google. El idioma va por la cookie `NEXT_LOCALE`.
5. **`capture.mjs`**: una entrada por imagen, que sabe a qué pantalla ir y qué estado armar
   (abrir «Agregar cliente», elegir Semanal recurrente con Lun/Mié/Vie, abrir «Editar
   recurrencia» de la serie recién creada, filtrar Actividad reciente por entrenamientos…). Los
   textos de los botones salen de `messages/<idioma>.json`, así que un cambio de copy no rompe la
   captura. La calculadora de precios es del sitio público: `run.sh` levanta `astro dev` de
   `pocket-genes/` (:4417).

Lo que la captura muestra está en el fixture, no se inventa en el navegador. Hoy queda afuera
`conectar-tu-ia-mcp/04-claude-code-ejemplo-web-*` (Claude Code leyendo Corvo por MCP): no es una
pantalla del portal y necesita una conexión MCP real. Dos cosas que las capturas muestran tal
cual son del producto, no del harness: el diálogo «Editar recurrencia» y el menú del día de la
Agenda tienen textos en castellano fijos (también en `en`), y la Agenda / mini calendario de la
ficha muestran el nombre en inglés de hábitos y rutinas también en `es` (`name.en ?? name.es`).

### Twin vectors (gc-fitness #1644)

The case tables shared with the apps and the Cloud Functions (billing, civil-date,
habit-schedule, habit-compliance, nutrition plan resolution / coach grid, recurrence
expansion, assigned-by, client attention, challenge standings) live ONCE in gc-fitness
`twin-vectors/`. Vercel builds this repo without gc-fitness, so
`src/lib/gc-fitness/__tests__/twin-vectors/` holds a **pinned copy** plus a `MANIFEST.json`
of sha256 hashes. Never edit those copies here:

1. change the canonical file in gc-fitness;
2. there, run `scripts/check-twin-vectors.py --sync --website <this checkout>`;
3. commit the copies here in the same change set.

`twin-vectors.test.ts` fails when a copy no longer matches its manifest hash; gc-fitness
`scripts/check-twin-vectors.py` (the `vectors` step of its release gate) fails when this copy
no longer matches the canonical file.

## Dependency overrides

`package.json` → `"overrides"` (JSON has no comments, so the reasons live here):

- ~~`"next-auth": { "nodemailer": "$nodemailer" }`~~ — **removed with next-auth
  (#470).** It existed only because `next-auth@4` declared `peerOptional
  nodemailer@"^7.0.7"` (ERESOLVE outages #350, 2026-09-09, #395). With next-auth
  uninstalled a clean `npm ci` (no `--legacy-peer-deps` / `--force`) resolves
  nodemailer 10 with no override. A nodemailer bump is still tested with
  `rm -rf node_modules && npm ci` → `npm run build` → `npm run check:deploy-skew`.
- **`"@grpc/grpc-js": "^1.14.6"`** — `@firebase/firestore` (client SDK) pins
  `~1.9.0`, which has no patched release for GHSA-m9gg-hp2v-232j /
  GHSA-f596-whhp-79r4. Forcing the 1.14 line (same one firebase-admin already
  uses) dedupes it. Drop it once `@firebase/firestore` moves past 1.9.
- **`"uuid": "^11.1.1"`** — closes the uuid advisory without taking
  firebase-admin 14 (see `.github/dependabot.yml`).

## Authentication

Login is backend-controlled. Access is granted to emails in the SDK's `TEAM_ALLOWLIST` and to users with an active admin role assignment in Firebase (for example `full_admin`, `institution_admin`, or `institution_doctor`). Email account creation now checks that access first, creates the auth account only after approval, and then sends the authenticated user into a complete-profile flow that writes the required Firebase profile documents plus the matching `report_owners/{uid}` and `object_owners/{uid}` identities.

### Pocket Genes session (no next-auth, #470)

- **Login:** the browser gets a Firebase ID token (`goldencrow-pocketgenes`) and
  `POST`s it to `/api/auth/login` with `project` + `accessSurface`. The route
  (`src/app/api/auth/[...auth]/route.ts`) calls the SDK's `POST /auth/login`
  (token verification + per-project `TEAM_ALLOWLIST` + surface, unchanged) via
  `authorizeCredentials` in `src/lib/auth.ts`, then sets the session cookie.
- **Cookie:** `__Secure-backoffice.session-token` (`backoffice.session-token`
  over http): httpOnly, `SameSite=Lax`, a JWE (`dir`/A256GCM) keyed by HKDF of
  `NEXTAUTH_SECRET` with its own label. Claims: `name`, `email`, `picture`,
  `sub`, `project`, `accessSurface`. 30 days, rolled by `proxy.ts` once it is a
  day old. Code: `src/lib/backoffice-session.ts`.
- **Reading it:** `getServerSession()` from `@/lib/session` (server) and
  `signIn` / `signOut` / `getSession` from `@/lib/session-client` (browser) —
  same shapes as the next-auth calls they replaced. `proxy.ts` gates every
  non-public path with the same redirects next-auth's `withAuth` did
  (`/login`, `/patient-portal/login`, `/pgflex/login`, `/publisher-portal/login`
  with `?callbackUrl=`; a `pgflex` / `publisher-portal` session on the main
  surface goes to its own home).
- **Isolation:** Corvo (`/gc-fitness/*`) keeps `GcFitnessAuthToken` +
  `next-firebase-auth-edge`; neither cookie opens the other surface. We did not
  move Pocket Genes onto `next-firebase-auth-edge`: it needs a
  `goldencrow-pocketgenes` service account in the backoffice (new secrets), ties
  the session to Firebase refresh tokens, and would have to store
  `project`/`accessSurface` as custom claims on the shared Firebase users.

#### Transition from next-auth — and its sunset

Sessions minted by next-auth before #470 (`__Secure-next-auth.session-token`,
or `next-auth.session-token` over http, incl. chunked `.0`/`.1`) keep working:
`readSessionFromCookies` decrypts them with next-auth v4's derivation
(HKDF-SHA256 of `NEXTAUTH_SECRET`, info `NextAuth.js Generated Encryption Key`,
A256GCM) and `proxy.ts` / `GET /api/auth/session` re-issue them as the new
cookie. The legacy cookie is **not** deleted on migration, so a
`npx vercel rollback` keeps those users signed in (only users who signed in
fresh after the deploy would have to sign in again after a rollback); logout and
a fresh login delete it. Tabs opened before the deploy run next-auth/react's
client, so `/api/auth/{csrf,providers,callback/credentials,signout,_log}` still
answer its wire protocol. Tests pin all of it against cookies generated with the
real next-auth 4.24.15 (`src/lib/__tests__/fixtures/next-auth-v4-sessions.json`).

**Sunset — 30 days after #470 reaches production** (next-auth's `maxAge`;
nothing refreshes a legacy cookie after the deploy, so none can still be valid):
in a separate PR delete `decodeLegacyNextAuthToken`, `LEGACY_COOKIE_NAMES` and
the legacy branch of `readSessionFromCookies`, the "TRANSITION" endpoints in
`app/api/auth/[...auth]/route.ts`, and the fixtures. Keep `NEXTAUTH_SECRET` —
it is the new cookie's root secret.

## Sections

| Section | Path | Description |
|---------|------|-------------|
| Dashboard | `/` | Live counts for users, reports, community, learning |
| Users | `/users` | User list with search, edit, cascade delete |
| Reports | `/reports` | DNA report list with source filter, detail, delete |
| Learning | `/learning` | Learning module and lesson browser |

## GC Fitness — Vercel environment setup

The GC Fitness trainer surface (`/gc-fitness/*` routes — clients roster,
per-client deep view, chat, habits, exercises, schedule, settings, templates)
requires per-project Firebase Admin credentials in Vercel. These are scoped
to the `gcfitness-3476b` Firebase project and are NOT shared with the existing
MyDNAMap / Pocket Gyms env vars (Pitfall 16 isolation — separate Firebase
projects, separate cookies, separate allowlists).

Follow the runbook in:

- `.planning/phases/11-backoffice-slot-in/11-08-env-vars-setup-PLAN.md`
  (full step-by-step paste flow + troubleshooting)
- `.env.example` (variable names + brief provenance per key)

### Key facts

- **Firebase project:** `gcfitness-3476b` (separate from MyDNAMap + Pocket Gyms).
- **Bundle ID (iOS):** `com.goldencrow.fitness` (configured in Firebase).
- **Trainer allowlist:** currently not enforced. The login flow promotes any
  authenticated Google account to a GC Fitness trainer. The env var remains in
  the manifest for future tightening, but it is not used by the live gate now.
- **Private key encoding:** BASE64 (avoids newline-escape issues in the Vercel
  env-var UI). Encode with `printf '%s' '<key>' | base64`.
- **Cookie signing:** rotate `GC_FITNESS_COOKIE_SIGNATURE_KEY` annually or when
  leaked via `openssl rand -hex 32`. Use different values for Production /
  Preview / Development environments.

### After Vercel paste — smoke test

After pasting the 10 vars into Vercel → Settings → Environment Variables and
redeploying with build cache disabled:

1. Sign in at the deployed `/login` with any Google account.
2. Pick the GC Fitness card from the project selector (added by plan 11-03).
3. You should land at `/gc-fitness/clients` (the trainer roster) without
   seeing the `auth-helpers.ts: server misconfigured` error.
4. Click any roster row → the per-client deep view (`/gc-fitness/clients/[id]`)
   should render with the 4-widget Suspense grid (added by plan 11-07).

If any step fails, see the troubleshooting section of the 11-08 runbook.

## Deploys and the stale-tab problem (#382)

A tab opened before a deploy can lose the ability to save. When the server no
longer knows the Server Action ID the tab posts, it answers **404** with
`x-nextjs-action-not-found: 1`, and the client throws `UnrecognizedActionError`
(code `E715`):

```
Server Action "404583b2…" was not found on the server.
```

A coach hit that under a form they had already filled in. The only escape is a
hard reload, which used to throw the form away — that is the actual injury, not
the error text.

### 0. The fixed key — `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`

Next.js computes every action ID as a hash of **this key + the file path + the
export name** (the first byte also encodes which arguments the function uses).
Unset, `next build` invents a random key (cached in `.next/cache` for at most 14
days), so a redeploy could rotate every ID at once. With the key fixed in Vercel
(Production and Preview), an action keeps its ID across deploys as long as its
file, name and arguments don't change. The key also encrypts the values inline
closures capture, so it must be the same at build and runtime — Vercel injects
one value into both.

- A production build (`VERCEL_ENV=production`) **fails** without a valid key —
  `src/lib/server-actions-key.ts`, called from `next.config.ts`. That is on
  purpose: a missing key looks exactly like working until the next deploy.
- Generate it with `openssl rand -base64 32`. Never commit it. Changing it
  rotates every ID once, like the old behavior did on every deploy.
- `bash scripts/verify-action-ids.sh` (from `backoffice/`) proves the key is
  doing its job: two clean builds with the same key must give identical IDs,
  and a third with another key must change all of them. ~1.5 min.

#### Rules for anyone touching a Server Action

The key does **not** protect against changing an action itself. Any of these
gives the action a new ID, and every tab opened before the deploy gets the
"not found" error on its next submit:

- **renaming** an exported action, or **moving** it to another file;
- **changing which arguments it uses** (the ID's first byte encodes them);
- **inline `"use server"` closures — none left, and none allowed.** Next names
  them by position (`$$RSC_SERVER_ACTION_0`, `_1`, …), so inserting one shifted
  every closure after it, and an old tab's ID could then resolve to a
  *different* closure and run it with its form data (measured on
  `admin/page.tsx`: the old "promote to admin" ID ran "add to allowlist"). All
  20 now live as named exports in `actions.ts` modules next to their pages;
  per-render values (an email, a client id) go through `.bind(null, …)` — which
  the client can see and alter, so the action must re-check ownership, as these
  do. `src/lib/__tests__/no-inline-server-actions.test.ts` fails if an inline
  one comes back. With named exports, adding an action to a module adds one ID
  and moves none (measured: 205 → 206, zero changed).

When an action in use has to change shape, **keep the old one exported for at
least one deploy** next to the new one (a thin wrapper is enough), and remove it
in a later deploy — a day later is fine; tabs older than that will hit the
banner and recover from the draft.

#### The guards (run them; they exist because each of these already happened)

| What | Where | When |
|---|---|---|
| **Server Actions contract** — every exported action (file, name, argument shape) is listed in `server-actions.contract.json`; a removed, renamed, moved or re-shaped action fails `npx jest` | `src/lib/__tests__/server-actions-contract.test.ts` | always (part of `npx jest`). New action → `npm run actions:contract`. Removing one on purpose → same command moves it to `retired` with the date, for review |
| **Deploy skew check** — builds `origin/main` and the working tree with the same key; every old action ID must still exist and point to the SAME action; then smoke-tests the new build under `--no-experimental-require-module` (login 200, protected page 307, session API loads firebase-admin → 403, all assets 200, an old ID still routed, no `ERR_REQUIRE_ESM`) | `npm run check:deploy-skew [base-ref]` (~1–2 min) | before merging any PR that touches a `"use server"` file **or dependencies** |
| **Server packages load without require(esm)** — the Vercel function runtime refuses it; Node 24 locally does not, so everything was green while production 500'd (2026-10-15, firebase-admin 14 → jwks-rsa 4 → jose 6) | `src/lib/__tests__/server-deps-load-without-require-esm.test.ts` | always (part of `npx jest`) |
| **No inline `"use server"` closures** | `src/lib/__tests__/no-inline-server-actions.test.ts` | always |
| **Every exported Server Action checks auth** — each export of each `"use server"` file must call an auth helper (`getCurrentTrainer`/`getCurrentAdmin`/…), a same-file function that does, or a guarded export of another `"use server"` file it imports; deliberate exceptions go in `INTENTIONALLY_PUBLIC` with the reason (empty today). `countOpenReports` answered anyone until #451 | `src/lib/__tests__/server-actions-require-auth.test.ts` (#483) | always |
| **Last boundary** — a ChunkLoadError / missing action reloads once onto the new deployment, never loops; other errors keep their flow | `src/app/__tests__/global-error.test.tsx`, `route-error-boundary.test.tsx`, `stale-aware-query-caches.test.ts` | always |

What none of them can cover: the previous build's JS chunks (no Skew Protection) —
an old tab that lazily loads one hits the banner and the drafts bring the form back.

### 0b. Branches don't deploy at all (`git.deploymentEnabled`, #451)

`vercel.json` sets `"git": {"deploymentEnabled": {"*": false, "main": true}}`
in **both** projects. Previews were never built (the ignore step below
cancelled them), but each branch push still CREATED a deployment, and those
count toward the Hobby plan's daily deployment limit: on 2026-10-16 about 20
PR branches × 2 projects exhausted it, and a teammate's merge to `main` was
refused with "Deployment rate limited — retry in 24 hours". Now only `main`
creates deployments.

### 1. `vercel.json` → `scripts/vercel-ignore-build.sh`

The Ignored Build Step. It aborts the build (exit **0** — Vercel's codes are
inverted: 0 aborts, 1 builds) when a production commit changed nothing under
`backoffice/`. A canceled build is never promoted, so the production alias
keeps pointing at the deployment coaches already have open and no IDs rotate.

Two things about it are important:

- **The visible version bump counts as a backoffice change — so the hook only
  bumps when the commit ships backoffice code.** `.githooks/pre-commit` runs
  `bump-sidebar-version.py`, which bumps `src/lib/app-version.ts` only if the
  commit stages something else under `backoffice/`. Production redeploys when
  that file changes, so the authentication screen always shows the running
  version; and a `pocket-genes/`-only commit carries no bump, so it does not
  redeploy (until 2026-10 it did, and every marketing commit rotated the action
  IDs). `scripts/__tests__/bump-sidebar-version.test.ts` commits through the
  real hook and checks Vercel's decision on the result.
- **It runs from the Root Directory** (`backoffice/`), so `.` means the
  backoffice subtree. The script asserts this via `package.json` and builds on
  any doubt, because the dangerous failure is a confident wrong "nothing
  changed" that stops shipping the backoffice with every deploy looking green.

`scripts/__tests__/vercel-ignore-build.test.ts` drives it through real throwaway
git repos, including version-only and marketing-plus-version commits.

Note this only helps commits that leave `backoffice/` alone. The `discover`
surface (MyDNAMap) lives in the same Next app, so its commits legitimately
redeploy. With the fixed key that no longer rotates the action IDs, but every
deploy still deletes the previous build's JS chunks (no Skew Protection), so an
old tab can fail to load a chunk — the banner below covers that symptom too.

### 2. `StaleDeploymentBanner` (the floor)

Mounted in `app/gc-fitness/layout.tsx`. Detects the unrecognized-action error —
by class name, by Next's `E715` code, and by message, since any one of the three
can be renamed — and shows a bar explaining the tab is old, with the reload on a
button.

**It deliberately does not reload by itself.** Losing the filled-in form is the
reported injury; an automatic refresh causes it faster and every time. Call
sites route their own `catch` through `noteIfStaleDeployment(err)` so they skip
their "try again" toast: from a stale tab, every retry fails identically. Every
gc-fitness `QueryClient` spreads `staleAwareQueryCaches()` so actions called
from `useQuery`/`useMutation` (polling included) reach the banner too.

**Drafts make the reload safe.** `useFormDraft` (`src/lib/gc-fitness/use-form-draft.ts`)
keeps the long forms in `sessionStorage` under `draft:<form>:<entity>`: restored
with a notice after the reload, cleared on a successful save, discarded on
cancel, wiped on sign-out. Wired into the exercise form, the habit form, the
nutrition meal and template dialogs and the assigned-workout editor; the routine
and nutrition-plan editors keep their own `localStorage` drafts. Client notes
are deliberately not drafted (sensitive). A new long form should use the hook —
and list any sensitive field in `omit`.

### 3. Vercel Skew Protection — NOT ENABLED, needs a Pro plan (and not planned)

This is the platform-level fix: Vercel keeps serving the matching deployment to
older clients instead of breaking their actions. It is a project setting
(**Settings → Advanced → Skew Protection**), not a `vercel.json` key.

The `golden-crow` team is on **Hobby**, and the API rejects it:

```
PATCH /v9/projects/<id>  {"skewProtectionMaxAge": 86400}
→ 400 invalid_billing_plan
  "Skew Protection is only available for Pro and Enterprise plans."
```

So it is a billing decision ($20/user/month), not a toggle. If the team upgrades:
enable the switch, confirm **Enable access to System Environment Variables** is
on (it is), redeploy, and verify with

```bash
curl -s https://golden-crow-backoffice.vercel.app/login | grep -c 'dpl='
```

which must be non-zero — Next.js stamps `?dpl=<deployment id>` onto its asset
URLs only when Skew Protection is live. It is currently `0`. Note the maximum
age defaults to one day, so a tab left open over a weekend still lands on the
banner above.

## GC Fitness — local operations runbook

### Local URLs

Run the backoffice locally:

```bash
cd backoffice
npm install
npm run dev
```

Open:

- Trainer login: `http://localhost:3001/gc-fitness/login`
- Dashboard: `http://localhost:3001/gc-fitness/dashboard`
- Clients: `http://localhost:3001/gc-fitness/clients`
- Schedule: `http://localhost:3001/gc-fitness/schedule`
- Workout templates: `http://localhost:3001/gc-fitness/templates`
- Exercise library: `http://localhost:3001/gc-fitness/exercises`
  (`/gc-fitness/library` redirects here)
- Habits: `http://localhost:3001/gc-fitness/habits`
- Chat: `http://localhost:3001/gc-fitness/chat`
- Settings / quick replies: `http://localhost:3001/gc-fitness/settings`

The GC Fitness routes use Firebase Auth plus the `GcFitnessAuthToken` cookie,
not the PocketGenes backoffice session (`backoffice.session-token`). That is why `/gc-fitness/*` has its own
login and logout flow.

### Seed the default exercise library

The exercise library is backed by the shared `exercises` collection. If the
catalog looks empty in a fresh project or local dev database, run:

```bash
cd backoffice
npm run seed:gc-fitness-library
```

That seed job now loads 300 default wger exercises and 15 starter workout
templates.

### Firebase database

Use the native Cloud Firestore `(default)` database in project
`gcfitness-3476b`. Do not point the iOS app or backoffice at the named
Firestore Enterprise / MongoDB database `gc-fitness-database`; native SDK
listeners require the native Firestore database.

Core collections:

| Collection | Document ID | Purpose |
|------------|-------------|---------|
| `users` | Firebase Auth UID | App user mirror. Trainer docs carry `role: "trainer"`; client docs carry `role: "client"`, `coachId`, `coachDisplayName`, and `coachPhotoURL`. |
| `user_mirror` | Lowercased email | Pre-created client placeholders when the app user does not exist yet. |
| `exercises` | `wger-{uuid}` or trainer custom ID | Exercise library metadata. Media fields are `gs://` Storage paths when available. |
| `workout_templates` | `tpl-{trainerUid}-...` | Reusable routines owned by one trainer. |
| `workout_assignments` | Generated assignment ID | A template snapshot assigned to a client for a scheduled date. |
| `workout_logs` | Client-written log ID | Completed workout session logs from iOS. |
| `habit_templates` | `global-*` or generated ID | Reusable habit library. Global templates are seeded/read-only; trainer templates are private to that trainer. |
| `habits` | Generated habit ID | Client-specific habit assignments copied from a template or created manually. |
| `habit_logs` | `{habitId}_{civilDate}` | Client daily habit check-ins. |
| `client_goals` | Generated goal ID | Coach-authored short/medium/long-term goals visible to the assigned client. |
| `chats` | Client UID | One coach/client thread metadata doc. |
| `chats/{clientUid}/messages` | Message ID | Chat messages. |
| `progress_photos` | Generated photo ID | Client-uploaded progress photo metadata. Image bytes live in Storage at `progress_photos/{clientUid}/...`. |
| `client_notes` | `{coachUid}_{clientUid}` | Trainer-private notes for one client. Clients cannot read these docs. |

Rules and composite indexes live in the iOS repo (`gc-fitness`) and are
deployed with Firebase CLI:

```bash
cd ../gc-fitness
npx firebase deploy --only firestore:rules,firestore:indexes --project gcfitness-3476b
```

Storage is required for chat attachments, exercise media, and progress photos.
Initialize Firebase Storage once from the Firebase console for project
`gcfitness-3476b`, then deploy storage rules:

```bash
cd ../gc-fitness
npx firebase deploy --only storage --project gcfitness-3476b
```

Storage rules cap user-uploaded chat images and progress photos at 1 MB.
The iOS app compresses images before upload, but oversized files are still
rejected at the rule layer.

### Trainer and admin login (multi-role)

GC Fitness now supports multi-role custom claims:

- `trainer`
- `admin`

A single user can hold both roles at the same time (`trainer + admin`).

On login (`/api/gc-fitness/login`), the trainer role is **re-affirmed, never
created** (#510 — it used to be handed to any non-client account, so a removed
coach could sign back in and get it back). `src/lib/gc-fitness/coach-access.ts`
→ `decideCoachGrant` admits only:

- an account whose claims already say coach (`role:"trainer"`, `roles[]` ∋
  trainer/admin, `admin:true`) — every existing coach has this, so no backfill;
- an email on the coach allowlist (`GC_FITNESS_TEAM_ALLOWLIST` env or an enabled
  `coach_allowlist/{email}` doc — same predicate as the functions' allowlist);

and never one with `users/{uid}.coachDisabled == true`. A `role:"trainer"` doc
alone is not a grant. Refusals answer 403 with a `code` (`client`,
`not-a-coach`, `coach-disabled`) that the login page translates. An admin removes
or restores a coach from `/gc-fitness/admin/coaches/[uid]` (`disableCoach` /
`reactivateCoach`): the mark, the claims (an admin role survives), the allowlist
entry's `enabled`, and a session revocation. A removed coach who is also an admin
gets an admin-only session. When accepted, the existing `admin` role is
preserved. Claims are normalized as:

- `role`: `"trainer"` (primary compatibility flag)
- `roles`: string array (example: `["trainer", "admin"]`)
- `admin`: boolean mirror (`true` when `roles` contains `admin`)

The login endpoint also upserts `users/{trainerUid}` with email, display name,
photo URL, and trainer profile fields so clients can display coach identity.

**Session revocation (#482).** The `GcFitnessAuthToken` cookie lives 12 days and
`getTokens` only decodes it, so its claims are a sign-in snapshot. Two halves
keep a removed coach out:

- `auth-helpers.ts` (`getCurrentGCFitnessUser`, React `cache()`d — one check per
  request, #491) asks `session-revocation.ts` → `assertSessionNotRevoked`, which
  reads the Auth user record and refuses (`Forbidden` → the page redirects to
  login) a deleted or disabled user, or one whose `tokensValidAfterTime` is after
  the token's `auth_time`. Roles come from the record's CURRENT custom claims, so
  a demotion applies on the next request. A successful lookup is reused for 30 s
  per instance; refusals are never cached. It fails CLOSED if the lookup errors.
- Writers: `deactivateClientForCoach` calls `revokeRefreshTokens`; the claim
  rewrites (transfer / unlink) call `revokeSessionsIfBackofficeRoleLost`, which
  revokes ONLY when a `trainer`/`admin` role goes away — revoking also signs the
  person out of the mobile app, so a client changing coach is left alone. A new
  path that disables an account or drops a role must do the same.

`proxy.ts` does not check revocation (it runs on every request and prefetch);
after a revocation its next token refresh fails and it redirects to login anyway.
In Jest, `jest.setup.ts` replaces `assertSessionNotRevoked` with a pass-through;
`session-revocation.test.ts` pins the real thing.

1. Log in at `/gc-fitness/login`.

### GC Fitness admin console

Route: `/gc-fitness/admin` (admin-only).

Current capabilities:

- List all coaches (`users.role == "trainer"`) with:
  - roles
  - clients count
  - custom workouts count
  - custom exercises count
- Add coach email to allowlist (`coach_allowlist/{email}` doc) — the way to make a
  new web-only coach (#510)
- Remove / reactivate a coach (`users/{uid}.coachDisabled`, #510)
- Promote an existing user email to admin (`trainer + admin` by default)
- Delete client with cascade
- Delete coach with cascade (including linked clients)

If a non-admin user opens `/gc-fitness/admin`, the app redirects to
`/gc-fitness/forbidden`.

### Coach CRM (`/gc-fitness/admin/crm`, #584)

Who we are reaching out to, where each coach prospect stands and when the next
touch is due — so coaches start coming in and paying (epic #580). Admin-only,
Admin SDK, same pattern as the rest of the console (server actions +
`getCurrentAdmin()`); the Pocket Genes CRM was only a UX reference.

- **Data**: `coach_crm_leads/{id}` + subcollection `activities` (the timeline).
  Field table in `src/lib/gc-fitness/coach-crm-model.ts`; constants in
  `collections.ts`. Statuses `nuevo → contactado → respondio → demo → prueba →
  activo` plus the exits `sin_respuesta | no_interesado | no_encaja`. Any status
  can move to any other in one click **except `activo`, which is only reached by
  «Convertir en coach»** (adds the email to `coach_allowlist` through the same
  `addCoachEmailToAllowlist`, stores `coachUid` when the user already exists).
  `estimatedMonthlyUsd` is derived on every write from `coachMonthlyPriceUsd`
  (`coach-pricing.ts`: USD 2 per client up to 10, USD 1 from the 11th).
- **Identity keys**: `instagram` (handle, lowercased, no `@`), `email`
  (lowercased) and `whatsapp` (E.164-ish, `+54…` default country) are
  normalized on write and are the dedupe keys for create, update and import.
- **List**: one query (`orderBy(updatedAt desc).limit(500)`), filters and the
  «Vence hoy» toggle applied in memory (`selectCoachCrmLeads`) — no composite
  index per filter combination. Funnel counters, URL filters, CSV export of the
  filtered rows.
- **Follow-ups**: `nextFollowUpAt` is stored as UTC noon of the civil day
  picked; «due» = that civil day in the admin's zone is today or past. The admin
  home shows the count + the 5 most overdue («Seguimientos de hoy»).
- **Templates**: `coach-crm-templates.ts` (es/en, pricing rule interpolated from
  `coach-pricing.ts`) feed the WhatsApp (`wa.me`) and `mailto:` buttons.
- **CSV import** (`/importar`): paste or upload, preview (create / duplicate /
  invalid), duplicates policy `skip` or `update` (fills empty fields, appends
  notes, never sets `activo`). Columns documented in `coach-crm-csv.ts`; Spanish
  headers are recognized.
- **Trail**: every mutation leaves an `activities` entry on the lead and an
  `admin_operations` row (`kind: crm_*`) that Monitoring already reads.
- **Firestore rules** live in gc-fitness (`allow read, write: if isAdmin()` on
  both the collection and the subcollection; denied for everyone else).
- Tests: `src/lib/gc-fitness/__tests__/coach-crm-*.test.ts`,
  `src/app/gc-fitness/admin/__tests__/crm-form-actions.test.ts`.

#### Public lead form (`POST /api/gc-fitness/public/coach-lead`, #585)

The «Quiero Corvo para mis clientes» form of the Astro site (`CoachLeadForm.astro`
on `/gc-fitness/precios/`, `/gc-fitness/coaches/` and their `/en/` twins) posts
here with `fetch`, cross-origin, without a session. A **route handler**, not a
Server Action: an action can only be invoked by a page of this same deploy and
its ID rotates with builds (#382). It is outside `proxy.ts` (the matcher only
re-adds `/api/gc-fitness/{login,logout}`), so it guards itself, in this order:

1. `Origin` must be in `COACH_LEAD_ALLOWED_ORIGINS` (`https://goldencrowvs.com`,
   `https://www.goldencrowvs.com`, `http://localhost:4321`) → else 403. `OPTIONS`
   answers the CORS preflight (204).
2. Rate limit per IP (`x-real-ip`, then the first `x-forwarded-for` hop): **5 per
   10 min, sliding window kept in memory** → 429. Limitation: the map lives in ONE
   function instance and is lost on cold start, so on Vercel the real cap is "5 per
   IP per warm instance". It stops someone hammering submit or a naive script, not a
   distributed attack — the next step would be Vercel Firewall / KV, not this map.
3. JSON body ≤ 16 KB; zod `{ name, instagram?, whatsapp?, email?, clientsEstimate?,
   city?, message?, locale: "es"|"en", website }` mapped through the CRM's own
   `coachCrmLeadInputSchema` (same normalizers/dedupe keys as the admin), and at
   least one of Instagram / WhatsApp / email → else 400 `{ error }`.
4. Honeypot `website` (a hidden field people never fill): filled → `200 { ok: true }`
   with NOTHING written or sent (the bot is not told).

Then `intakeCoachLead` (`coach-lead-intake.ts`, through the same
`coach-crm-writer.ts` as «Nuevo lead» in the admin) creates the lead with `source:
formulario`, `status: nuevo`, `owner` = first inbox address, `nextFollowUpAt` =
tomorrow (Buenos Aires civil day, stored at UTC noon like every follow-up) and an
activity «Llegó por el formulario del sitio» carrying the message, author
`createdBy: "public-form"`. A coach already in the CRM (same Instagram / email /
WhatsApp) is **not duplicated nor overwritten**: it gets a `note` activity
«Volvió a escribir por el formulario del sitio» and bumps `updatedAt`. Finally it
mails every address in `GC_FITNESS_CRM_INBOX_TO` (fallback
`GC_FITNESS_HEALTH_DIGEST_TO`; SMTP `GC_FITNESS_SMTP_*`), `Reply-To` = the lead's
email, with a link to `/gc-fitness/admin/crm/{id}`. A failed mail is logged and
does not fail the submission. Responses: `{ ok: true }` · 400/403/413/429 `{ error }`
· 500 `{ error }` when the write fails.

| Var | What |
|---|---|
| `GC_FITNESS_CRM_INBOX_TO` | Comma-separated recipients of the new-lead mail; the first one is the lead's `owner`. Optional: empty → `GC_FITNESS_HEALTH_DIGEST_TO`; both empty → the lead is saved, no mail. |

Smoke (`npm run build` → `smoke-start.mjs`, and `check:deploy-skew`): an empty
body answers **400, not 307** (proves it is public and loads) and the preflight
answers 204. Manual test against production (creates a real lead — delete it from
the CRM afterwards):

```bash
curl -i -X POST https://fit.goldencrowvs.com/api/gc-fitness/public/coach-lead \
  -H "Origin: https://goldencrowvs.com" -H "Content-Type: application/json" \
  --data '{"name":"Prueba formulario","instagram":"prueba.corvo","clientsEstimate":3,"city":"Buenos Aires","message":"test #585","locale":"es","website":""}'
```

Tests: `src/app/api/gc-fitness/__tests__/coach-lead.route.test.ts` (origin, CORS,
validation, honeypot, rate limit, happy path with mocked writer/mailer),
`src/lib/gc-fitness/__tests__/coach-lead-form.test.ts` (pure pieces),
`src/lib/gc-fitness/__tests__/coach-lead-intake.test.ts` (real writer on the fake
Firestore).

### Coach billing (`/gc-fitness/admin/billing`, #586)

How much to charge each coach per month and what has been collected, while
billing is manual (epic #580). Admin-only, Admin SDK, same pattern as the CRM.

- **Data**: `coach_billing_months/{coachId}_{YYYY-MM}` — schema in gc-fitness
  `.planning/schemas/coach_billing_months.md`; decoder in
  `src/lib/gc-fitness/coach-billing-model.ts`. **Split of writers, do not break
  it**: the numbers (`activeClients`, `activeClientIds`, `amountUsd`,
  `tier1Clients`, `tier2Clients`, `computedAt`) are written ONLY by the gc-fitness
  function `computeCoachBilling` (#1812); the backoffice writes ONLY `status`
  (`pendiente | cobrado | exento`), `paidAt` (now on `cobrado`, kept when it was
  already `cobrado`, null otherwise), `note`, `updatedBy`, `updatedAt`
  (`setBillingStatus`, + an `admin_operations` row `kind: billing_status`). A
  recompute never touches the admin's fields.
- **Month**: Buenos Aires civil month (UTC-3, like the function). `?month=` defaults
  to the last CLOSED month; future months are refused; the current month is a
  partial preview. `?coach=<uid>` highlights that row (the CRM lead links here when
  it has `coachUid`; each row links to `/gc-fitness/admin/coaches/<uid>`).
- **Computing**: the cron `computeCoachBillingMonthly` closes the previous month on
  the 1st at 06:00 Buenos Aires. «Recalcular mes» / «Calcular ahora» calls the
  deployed callable `https://us-central1-<project>.cloudfunctions.net/computeCoachBilling`
  with `{ month, dryRun: false }` and the **admin's own ID token**
  (`getCurrentAdminIdToken`; the callable requires the `admin` claim) — the same
  HTTPS pattern as `coachWeeklySummary` / `analyzeCoachBilling`. Errors come back
  as a reason (`billingAdmin.recompute.errors.*`). If the function isn't deployed
  the button says «no respondió»; from a terminal: `cd functions && npm run
  billing:coaches -- --month YYYY-MM` (gc-fitness).
- **Reads**: one query (`where month == M`) + one `users/{coachId}` per row in
  parallel for name/email (no `getAll`, it fails silently on Vercel).
- **Totals**: MRR = sum of `amountUsd` of the month (every status), split into
  cobrado / pendiente / exento, plus active clients. The admin home card shows the
  last closed month's MRR and how many coaches are pending.
- **CSV**: `exportBillingCsv(month)` (BOM + CRLF, formula-escaped like payments).
- Tests: `src/lib/gc-fitness/__tests__/coach-billing-*.test.ts`,
  `src/app/gc-fitness/admin/billing/__tests__/`.

### Platform health dashboard (`/gc-fitness/admin/health`, #566)

A homemade Datadog: one traffic-light tile per endpoint and per **flow**, over
1 h / 24 h / 7 d, read from the data Google already keeps — no new
infrastructure. It exists because on 2026-12-07 two failures ran for weeks
with every endpoint "green": `coachResendInvite` answering `200 {status:
"skipped"}` (gc-fitness#1762) and Android sign-ins dying before Firebase
(gc-fitness#1760/#1761).

| Source | What | Reader |
|---|---|---|
| Cloud Monitoring `run.googleapis.com/request_count` + `request_latencies` | per Cloud Run service (= one v2 function): 2xx/4xx/5xx, p50/p95, sparkline | `src/lib/gc-fitness/health/endpoints.ts` |
| Cloud Monitoring `serviceruntime.googleapis.com/api/request_count` (`identitytoolkit`) | sign-in per platform (the `credential_id` label is the API-key id: iOS / Android / web), web-flow starts vs completions | `health/identity.ts` |
| same metric for `firestore.googleapis.com` | `PERMISSION_DENIED` share | `health/identity.ts` |
| Firestore `users` + `user_mirror` (`inviteEmailStatus`, `inviteEmailLastAttemptAt`) | invite mail sent / skipped / failed | `health/invites.ts` |
| Cloud Logging `severity>=ERROR` on `cloud_run_revision` | errors that never became a 5xx | `health/logging.ts` |
| Firestore aggregate counts (`.count()`) over single-field timestamp ranges | **product flows**: what users did in the window vs. the previous window | `health/flows.ts` |
| Firestore `client_events` (range on `at`, projection `platform, flow, code` capped at 2 000) | **failures the apps report themselves** (gc-fitness#1765) | `health/client-events.ts` |
| Cloud Logging `jsonPayload.flow:*` on `cloud_run_revision` | **Cloud Functions flow log**: one tile per flow, ok / skipped / failed / rejected (gc-fitness#1765) | `health/flow-logs.ts` |

**Product flows** (section "Flujos de producto"). Every tile is a count in the
window against the previous window of the same length (`vs. ventana anterior:
N (−12 %)`). With a baseline of ≥ 20 events in the previous window a fall to
≤ 70 % is amber and ≤ 40 % red; with less history there is no trend to judge
(grey when both windows are empty). Red means the flow broke silently — a rule
rejecting the write, a decoder dropping a field, a Cloud Function denorm that
stopped — not that users got lazy in one hour.

| Tile | Collection · range field | Red means |
|---|---|---|
| Entrenos completados | `workout_logs.completedAt` (only completed logs carry one; `startedAt` for the "started" figure) | nobody can finish a workout (finalize transaction / rules) |
| Entrenos abandonados | `workout_logs.startedAt` in the window **shifted back 24 h**, projection `select("status")` capped at 2 000 docs; share still `active` | ≥ 50 % of starts never finish (amber ≥ 25 %, needs ≥ 10 starts): the finish path is broken on some build |
| Progressive overload (PR detectados) | completed logs in the window, projection `select("prs", "progressive_overload", "quick_mode")` capped at 2 000 | 0 % with ≥ 30 completed logs: the on-device PR detector stopped writing `prs[]` (amber < 5 %). The detail also shows how many ran in PO mode (#576) |
| Quick workouts (entrenos acortados) | completed logs with `quick_mode == true` (gc-fitness#1777; written by the apps from 2.4.0 only when it applies, never `false`): the SAME projection as the PR tile for the current window, plus `select("quick_mode")` over the previous window, both capped at 2 000. No composite `workout_logs(quick_mode, completedAt)` on purpose: ≤ 2 000 reads per load (cached 60 s) beats an index every log write pays for | the quick-mode finish stopped writing the marker (#818): a decoder dropping the field, the rules rejecting it, a build that lost the flag. Grey until 2.4.0 is out (0 vs 0 is "no events", never red) |
| Hábitos marcados | `habit_logs.loggedAt` (an untap keeps the doc with `deleted: true`, so it still counts as a tap) | habit check-ins stopped landing |
| Nutrición | `nutrition_logs.updatedAt` — client-days with a meal marked (co-written on every mark) | meal marking broke |
| Fotos de progreso | `progress_photos.createdAt` | uploads broke (Storage rules, metadata write) |
| Peso corporal | `users.bodyWeightRecordedAt` — the mirror of the latest `body_weight_logs` entry (counts USERS, not entries; the subcollection has no collection-group index) | weight logging / Health sync broke |
| Chats con mensajes | `chats.lastMessageAt` — the `onMessageCreated` denorm (counts CHATS, not messages; `collectionGroup("messages")` would also sweep `dm_threads` and `ai_coach` messages) | the chat write path **or the Cloud Function** stopped |

Quick workouts (#818) became countable with gc-fitness#1777: until 2.4.0,
`quickModeApplied` lived only in the apps' local session; from 2.4.0 the finish
writes a top-level `quick_mode: true` on the log (same pattern as the
`progressive_overload` boolean from #576). Logs without the field are not quick.

- **Thresholds live in ONE file**, `health/thresholds.ts`, with pure evaluators
  and a unit test per incident (`__tests__/health-thresholds.test.ts`). Colors
  come from there; the page only renders. Background services (triggers,
  schedules, `audit*`) get relaxed latency bands — a 40 s Firestore trigger is
  normal.
- **Credentials**: the same service account the Admin SDK uses
  (`GC_FITNESS_FIREBASE_ADMIN_*`), minted into a `cloud-platform` bearer by
  `health/google-access-token.ts`. It needs `roles/monitoring.viewer` and
  `roles/logging.viewer` on `gcfitness-3476b` (granted 2026-12-07). A missing
  role shows up as a yellow "degraded" box on the page, never as a 500.
- Data is cached 60 s per window (`unstable_cache`); the Monitoring API is
  metered (and the Logging API has a 60 reads/min quota).
- Reasons are message keys (`admin.health.reasons.*` in `messages/{en,es}.json`),
  so the page is bilingual like the rest of the admin.

#### Failures the apps report + the functions flow log (gc-fitness#1765)

Two tiles in "Flujos" cover what no server metric sees:

- **Fallos reportados por las apps** (`client-errors`). From 2.4.x iOS and Android
  write one doc to `client_events` per client-side failure — a sign-in that died
  before Firebase (the Android Credential Manager outage, gc-fitness#1760), a
  provisioning call that never answered, a workout finalize that threw:
  `{ uid, platform, flow, code, appVersion, build?, occurredAt, at }`, TTL 30 d.
  The reader ranges on `at` (server time) with a `select` capped at 2 000 docs,
  this window and the previous one. 0 green, 1–9 amber, ≥ 10 red
  (`THRESHOLDS.clientErrors`); the reasons name the three most frequent
  `platform flow/code ×n` triples.
- **Functions · {flow}** (`fn-flow`, one tile per flow seen). Every function
  step that matters logs one structured line `{ flow, step, outcome, message:
  "[flow] <flow>.<step> <outcome>" }`. `ok` is the step doing its job; `skipped`
  is a precondition that did not hold (no SMTP, no token, a quota) — the
  200-with-skipped class (#1762); `failed` is a thrown step; `rejected` is the
  function refusing on purpose ("account not provisioned") and is informational
  on its own. Any `skipped` or `failed` is amber; `failed` ≥ 5, or ≥ 20 % of
  ≥ 10 attempts, is red (`THRESHOLDS.functionFlow`). The headline is the success
  rate over the attempts (`rejected` excluded).

Both tiles only fill once the gc-fitness half ships (apps writing
`client_events`, functions emitting the flow log); until then they are absent /
grey, never red.

#### Daily digest mail (`/api/gc-fitness/admin/health-digest`)

A Vercel cron (`vercel.json` → `crons`, `0 12 * * *` UTC = 09:00 Buenos Aires)
GETs the route, which loads the 24 h board and mails ONE digest per recipient —
only when a tile or an endpoint is red or a source did not answer (amber is the
page's business). The mail is built by the pure `health/digest.ts` from the
Spanish catalog, so it reads like the page. Responses: `{sent, failed, red}`,
`{skipped: "nothing-to-report"}`, 503 `{skipped: "smtp-disabled"}` when there is
red and no SMTP, 401 on a bad bearer.

Env (production, **a human step in Vercel**; without them the route answers 503
`{skipped: "disabled"}` and nothing is sent — previews never mail anyone):

| Var | What |
|---|---|
| `CRON_SECRET` | Vercel sends `Authorization: Bearer $CRON_SECRET` with every cron call once it exists; the route accepts nothing else. Any long random string. |
| `GC_FITNESS_HEALTH_DIGEST_TO` | Comma-separated recipients. Also the fallback inbox of the public coach lead form when `GC_FITNESS_CRM_INBOX_TO` is unset (see "Public lead form"). |

The route is not behind the trainer-session middleware (`src/proxy.ts` only
matches `/api/gc-fitness/{login,logout}` under `/api/gc-fitness/*`), so the cron
reaches it unauthenticated and it guards itself with the secret. Manual run:
`curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/gc-fitness/admin/health-digest`.
SMTP is the existing `GC_FITNESS_SMTP_*` (see "Client invite email").

### Create a new admin user (runbook)

1. Ensure the person can sign in with Google on `/gc-fitness/login` (since #510
   that requires being a coach already — add their email to the allowlist first).
2. Open `/gc-fitness/admin` with an existing admin account.
3. In **Promote existing user to admin**, submit the target email.
4. Ask that user to sign out and sign in again to refresh token claims.
5. Confirm they can open `/gc-fitness/admin`.

Resulting role model:

- Trainer-only: `roles = ["trainer"]`
- Admin-only (supported): `roles = ["admin"]`
- Trainer + admin (recommended for coach operators): `roles = ["trainer", "admin"]`

### Cascade deletion safety

Admin console currently exposes destructive operations:

- `Delete client (cascade)` requires confirmation text `DELETE CLIENT`
- `Delete coach (cascade)` requires confirmation text `DELETE COACH`

Both actions run server-side with Firebase Admin SDK and are intended for
operator-only recovery/cleanup workflows.

Dry-run and audit:

- Each delete form has a `Dry run` button and an `Execute` button.
- Dry run computes impact counts without deleting data.
- Both dry-run and execute attempts are logged to `admin_operations` with
  actor, mode, target uid, status, and summary payload.

### Add or assign a client

Go to `/gc-fitness/clients`.

The "Add client" form accepts an email and name:

- If a Firebase Auth user already exists for that email, the action sets that
  user's custom claims to `role: "client"` and `coachId: trainer.uid`, writes
  `users/{clientUid}`, and creates/merges `chats/{clientUid}`.
- If the Auth user does not exist yet, the action writes
  `user_mirror/{lowercaseEmail}` so the client can be attached when they
  onboard in the app.

After a client is attached, they appear in the roster and their chat thread
is reachable from `/gc-fitness/chat`.

The roster also shows pre-created `user_mirror` entries that belong to the
current coach and have not signed in yet. They are marked as pending sign-in
and stay non-clickable until the app user materializes.

The attach flow also copies the trainer's display name and photo URL onto the
client doc as `coachDisplayName` and `coachPhotoURL`. The iOS app reads those
fields from the client's own `users/{clientUid}` document.

### Assign workouts

1. Confirm templates exist at `/gc-fitness/templates`.
2. Open `/gc-fitness/schedule`.
3. Pick a client.
4. Assign a template to the desired date.

The assignment writes a `workout_assignments` document with a denormalized
`templateSnapshot`. iOS reads assignments by `clientId` and `scheduledFor`,
so changes to the original template do not mutate already-assigned workouts.

### Chat

Client messages are stored under `chats/{clientUid}/messages`. The parent
`chats/{clientUid}` doc stores the trainer id, last-message preview, last
message timestamp, and unread counters. In production this denormalization
should be handled by the `onMessageCreated` Cloud Function; the backoffice
also updates the parent doc when the trainer sends a message so local testing
works before functions are deployed.

Open `/gc-fitness/chat`, select a conversation on the left, then reply from
the right pane. Direct links use:

```text
/gc-fitness/chat?chatId={clientUid}
```

### Client profile, notes, goals, and progress photos

Open `/gc-fitness/clients/{clientUid}` from the roster.

- `Private coach notes` writes `client_notes/{coachUid}_{clientUid}`. These
  are for the trainer only; they are not visible in iOS.
- `Goals` writes `client_goals` with `horizon: short | medium | long`.
  Active goals are visible on the client's iOS Dashboard.
- `Progress photos` reads `progress_photos` for that client and signs Storage
  URLs server-side for the dashboard gallery.
- In iOS, the client goes to `Settings → Progress photos` to upload a check-in
  image with an optional caption. The app writes the Storage object first and
  then the Firestore metadata document.

`/gc-fitness/users/{clientUid}` redirects to the same profile route so coach
links can use either naming convention.

### Assign habits

Open `/gc-fitness/habits`.

Use the reusable habit library for normal assignment:

1. Select a global or coach-owned template.
2. Select one or more clients.
3. Click `Assign selected`.

This copies the template into one `habits` document per client. Later edits to
that assignment affect only that client. Coaches can also create their own
templates from the same page; those templates are visible only to that coach.

Manual one-off habits still exist through `New habit`. iOS reads assigned
habits by `clientId` and lets the client mark today's value as complete from
the Habits tab and Dashboard mini-list. Habit completions are stored in
`habit_logs` using `{habitId}_{civilDate}` so one habit/day is idempotent.

### Client calendar

iOS Dashboard now shows a `Next 7 days` agenda. It reads future
`workout_assignments` by `clientId + scheduledFor` and recent completed
`workout_logs`; the view is intentionally client-side so coaches only need to
assign workouts from the backoffice schedule page.

The backoffice per-client daily timeline is lazy-loaded one day at a time:
the page fetches only the current day up front, and changing the selected day
pulls that single day on demand. This keeps Firestore reads lower and avoids
adding maintenance-heavy denormalization just to save a few extra queries.

### Seed exercise library and starter routines

The current native Firestore database starts empty. To preload the local/live
GC Fitness library:

```bash
cd backoffice
npm run seed:gc-fitness-library -- --exercise-count 300 --trainer-email trainer@example.com
```

The script:

- Fetches wger exercise metadata.
- Writes 300 `exercises` docs when enough English records are available.
- Writes 15 starter `workout_templates` for the selected trainer.
- Is idempotent and uses deterministic seeded template IDs.

Current media note: the app's model expects demonstration media as MP4 files
in Firebase Storage referenced by `gs://...`, not raw external GIF URLs. The
seed stores upstream image/video references under `sourceMedia` for later
transcoding/upload, while `mediaURL` and `thumbnailURL` stay `null` until the
Storage pipeline is run.

The older wger media pipeline lives in `../gc-fitness/scripts/wger`. It can
pull curated wger records, transcode videos with `ffmpeg`, and upload MP4s
to Firebase Storage. That curated set currently contains 124 records, so it
does not by itself satisfy the 300-exercise library target.
