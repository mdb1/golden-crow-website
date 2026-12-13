#!/usr/bin/env bash
# Capturas del panel web para el blog de Corvo (#582), de punta a punta.
#
#   backoffice/scripts/blog-shots/run.sh <dir-raw> [es|en|both] [--only <slug|nombre>[,…]]
#
# 1. Levanta Auth + Firestore + Storage en PUERTOS PROPIOS (18080/19099/19199, hub 14400):
#    no choca con `scripts/ui-tests.sh` ni `marketing-capture.sh` de gc-fitness (8080/9099/…),
#    que pueden estar corriendo en la misma máquina.
# 2. Por idioma: vacía los emuladores, siembra el fixture de marketing de gc-fitness
#    (`GC_MKT_COACH=1 GC_MKT_LANG=<idioma>`) y encima `seed-blog.mjs` (lo que sólo el panel
#    necesita), y corre `capture.mjs`.
# 3. El panel corre con `next dev` apuntado a los emuladores y con una cuenta de servicio
#    DESCARTABLE generada acá: si algún camino se saltea el emulador, falla contra Google en
#    vez de leer o escribir producción. `.env.local` sigue aportando lo público (project id,
#    api key) y la clave de las cookies; nada de eso se imprime.
# 4. La calculadora de precios es del sitio público: levanta `astro dev` de pocket-genes.
#
# BLOG_SHOTS_HOLD=1 deja todo levantado al terminar (para mirar o depurar una pantalla a mano).
#
# Requisitos: JDK 21 (/opt/homebrew/opt/openjdk@21), firebase-tools, el checkout de gc-fitness
# (por defecto hermano de este repo; si no, GC_FITNESS_REPO=<ruta>) con `npm ci` hecho,
# `npm ci` en backoffice/ y pocket-genes/, `npm install` en esta carpeta (playwright-core) y
# Google Chrome (o BLOG_SHOTS_CHROME=<ejecutable>). Después:
#   cd pocket-genes && node scripts/blog-shots.mjs --raw <dir-raw>
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKOFFICE="$(cd "$HERE/../.." && pwd)"
REPO_ROOT="$(cd "$BACKOFFICE/.." && pwd)"
GC_FITNESS_REPO="${GC_FITNESS_REPO:-$REPO_ROOT/../gc-fitness}"

OUT="${1:?uso: run.sh <dir-raw> [es|en|both] [--only <slug|nombre>[,…]]}"
LOCALES="${2:-both}"
shift $(( $# >= 2 ? 2 : 1 ))
EXTRA_ARGS=("$@")
[[ "$LOCALES" == "both" ]] && LOCALES="es en"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"

PROJECT_ID="gcfitness-3476b"
FS_PORT="${BLOG_SHOTS_FIRESTORE_PORT:-18080}"
AUTH_PORT="${BLOG_SHOTS_AUTH_PORT:-19099}"
STORAGE_PORT="${BLOG_SHOTS_STORAGE_PORT:-19199}"
HUB_PORT="${BLOG_SHOTS_HUB_PORT:-14400}"
DEV_PORT="${BLOG_SHOTS_DEV_PORT:-3417}"
SITE_PORT="${BLOG_SHOTS_SITE_PORT:-4417}"

say() { printf '\n\033[1;33m▶ %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

[[ -f "$GC_FITNESS_REPO/scripts/marketing/seed-marketing.mjs" ]] || die "no encuentro gc-fitness en $GC_FITNESS_REPO (GC_FITNESS_REPO=<ruta>)"
[[ -d "$HERE/node_modules/playwright-core" ]] || die "falta playwright-core: (cd $HERE && npm install)"
[[ -f "$BACKOFFICE/.env.local" ]] || die "falta backoffice/.env.local"
for port in "$FS_PORT" "$AUTH_PORT" "$STORAGE_PORT" "$HUB_PORT" "$DEV_PORT" "$SITE_PORT"; do
  if lsof -ti ":$port" >/dev/null 2>&1; then die "el puerto $port está ocupado (BLOG_SHOTS_*_PORT para cambiarlo); no mato nada ajeno"; fi
done
if [[ -z "${JAVA_HOME:-}" ]]; then export JAVA_HOME=/opt/homebrew/opt/openjdk@21; fi
"$JAVA_HOME/bin/java" -version 2>&1 | grep -qE '"(2[1-9]|[3-9][0-9])' || die "firebase-tools necesita JDK 21+ (JAVA_HOME=$JAVA_HOME)"

WORK="$(mktemp -d "${TMPDIR:-/tmp}/blog-shots.XXXXXX")"
PIDS=()
SITE_STARTED=0
cleanup() {
  # `astro dev` sin TTY se manda solo a segundo plano (sobrevive a su padre): se para con `stop`.
  if (( SITE_STARTED )); then (cd "$REPO_ROOT/pocket-genes" && npx astro dev stop >/dev/null 2>&1) || true; fi
  for pid in "${PIDS[@]:-}"; do [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT
trap "exit 130" INT
trap "exit 143" TERM

# ── emuladores ───────────────────────────────────────────────────────────────────
cp "$GC_FITNESS_REPO/firestore.rules" "$GC_FITNESS_REPO/storage.rules" "$WORK/"
cat > "$WORK/firebase.json" <<EOF
{
  "firestore": { "rules": "firestore.rules" },
  "storage": { "rules": "storage.rules" },
  "emulators": {
    "firestore": { "port": $FS_PORT, "websocketPort": $((HUB_PORT + 100)) },
    "auth": { "port": $AUTH_PORT },
    "storage": { "port": $STORAGE_PORT },
    "hub": { "port": $HUB_PORT },
    "logging": { "port": $((HUB_PORT + 200)) },
    "ui": { "enabled": false },
    "singleProjectMode": true
  }
}
EOF
# ⚠️ TMPDIR propio: el emulador de Storage guarda los blobs en $TMPDIR/firebase/storage y otro
# emulador de la máquina (el de los UI tests) los borra al apagarse → «ENOENT … blobs» y se cae.
mkdir -p "$WORK/tmp"
say "emuladores en :$FS_PORT / :$AUTH_PORT / :$STORAGE_PORT"
(cd "$WORK" && TMPDIR="$WORK/tmp" exec firebase emulators:start --only auth,firestore,storage --project "$PROJECT_ID") >"$WORK/emulators.log" 2>&1 &
PIDS+=($!)
for _ in $(seq 1 90); do grep -q "All emulators ready" "$WORK/emulators.log" 2>/dev/null && break; sleep 2; done
grep -q "All emulators ready" "$WORK/emulators.log" || { tail -20 "$WORK/emulators.log"; die "los emuladores no arrancaron"; }

export GCLOUD_PROJECT="$PROJECT_ID"
export FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:$AUTH_PORT"
export FIRESTORE_EMULATOR_HOST="127.0.0.1:$FS_PORT"
export FIREBASE_STORAGE_EMULATOR_HOST="127.0.0.1:$STORAGE_PORT"
export STORAGE_EMULATOR_HOST="http://127.0.0.1:$STORAGE_PORT"
export GC_TEST_TZ="America/Argentina/Buenos_Aires"
export TZ="$GC_TEST_TZ"
export GC_MKT_COACH=1
export GC_MKT_TRIGGER_WAIT_MS=0   # sin emulador de Functions: no hay trigger que esperar

seed() {
  local lang="$1"
  curl -fsS -X DELETE "http://127.0.0.1:$FS_PORT/emulator/v1/projects/$PROJECT_ID/databases/(default)/documents" >/dev/null
  curl -fsS -X DELETE "http://127.0.0.1:$AUTH_PORT/emulator/v1/projects/$PROJECT_ID/accounts" >/dev/null
  say "fixture de marketing ($lang) + seed-blog"
  (cd "$GC_FITNESS_REPO" && GC_MKT_LANG="$lang" node scripts/marketing/seed-marketing.mjs) 2>&1 | grep -v MetadataLookupWarning | grep -v trace-warnings
  (cd "$BACKOFFICE" && GC_MKT_LANG="$lang" node scripts/blog-shots/seed-blog.mjs)
}

start_dev() {
  # Cuenta de servicio descartable: válida como PEM, inútil contra Google.
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$WORK/throwaway.pem" 2>/dev/null
  # El catálogo compartido de ejercicios se cachea (`unstable_cache`, 1 h): sin borrar el cache
  # el editor de rutinas puede quedarse con el de una corrida anterior.
  rm -rf "$BACKOFFICE/.next/cache" "$BACKOFFICE/.next/dev/cache"
  say "next dev en :$DEV_PORT (contra los emuladores)"
  (cd "$BACKOFFICE" && \
    GC_FITNESS_FIREBASE_ADMIN_CLIENT_EMAIL="blog-shots@$PROJECT_ID.iam.gserviceaccount.com" \
    GC_FITNESS_FIREBASE_ADMIN_PRIVATE_KEY="$(base64 < "$WORK/throwaway.pem" | tr -d '\n')" \
    NEXT_TELEMETRY_DISABLED=1 exec npx next dev -p "$DEV_PORT") >"$WORK/next-dev.log" 2>&1 &
  PIDS+=($!)
  for _ in $(seq 1 90); do curl -fsS -o /dev/null "http://localhost:$DEV_PORT/gc-fitness/login" 2>/dev/null && return 0; sleep 2; done
  tail -30 "$WORK/next-dev.log"; die "next dev no respondió"
}

start_site() {
  say "sitio público (astro dev) en :$SITE_PORT"
  SITE_STARTED=1
  (cd "$REPO_ROOT/pocket-genes" && exec npx astro dev --port "$SITE_PORT") >"$WORK/astro.log" 2>&1 &
  PIDS+=($!)
  for _ in $(seq 1 60); do curl -fsS -o /dev/null "http://localhost:$SITE_PORT/gc-fitness/precios/" 2>/dev/null && return 0; sleep 2; done
  tail -20 "$WORK/astro.log"; die "astro dev no respondió"
}

status=0
first=1
for lang in $LOCALES; do
  seed "$lang"
  if (( first )); then start_dev; start_site; first=0; fi
  say "capturas ($lang) → $OUT"
  (cd "$HERE" && BLOG_SHOTS_BASE_URL="http://localhost:$DEV_PORT" \
    node capture.mjs --locale "$lang" --out "$OUT" --site "http://localhost:$SITE_PORT" ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}) || status=1
done
if [[ "${BLOG_SHOTS_HOLD:-0}" == "1" ]]; then
  say "BLOG_SHOTS_HOLD=1: emuladores, panel (http://localhost:$DEV_PORT) y sitio quedan arriba; Ctrl-C para cerrar"
  wait
fi
exit $status
