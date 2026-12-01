#!/usr/bin/env bash
# Proves the backend's production image: it builds, Fly's release command
# migrates a fresh Postgres 16 with it, and it boots in production mode and
# answers. CI's `image` job runs it on every pull request and push.
#
#   scripts/image-smoke.sh               build apps/backend/Dockerfile, then prove it (needs Docker)
#   scripts/image-smoke.sh --image TAG   prove an image already built (CI builds it with a layer cache)
#   scripts/image-smoke.sh --local       the same checks against `node` and a local production build
#                                        (`pnpm build` first), on the Postgres SMOKE_ADMIN_DATABASE_URL
#                                        names (default postgresql://postgres@localhost:5432/postgres)
#
# The release command and the [env] values are read from apps/backend/fly.toml,
# never copied here, so the two cannot drift. Every secret is generated at run
# time. No mail service is set, as production runs without one, so password
# reset by mail is off. Barcode lookups point at a closed local port.
#
# Exits 0 when every check passed, 1 when any failed. Each check prints PASS or
# FAIL with its name. On any failure the server's log is printed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FLY_TOML="$ROOT/apps/backend/fly.toml"
FIXTURE="$ROOT/apps/backend/src/scripts/fineliImport/__tests__/fixtures/release-a"
DB_NAME="hovimestari_image"
RUN_ID="$(openssl rand -hex 4)"

MODE="docker"
IMAGE=""
case "${1:-}" in
  "") ;;
  --image)
    IMAGE="${2:?--image needs a tag}"
    ;;
  --local) MODE="local" ;;
  *)
    echo "Usage: scripts/image-smoke.sh [--image TAG | --local]" >&2
    exit 2
    ;;
esac

FAILED=()
WORK="$(mktemp -d)"
SERVER_LOG="$WORK/server.log"
SERVER_PID=""
NET="hm-smoke-$RUN_ID"
PG="hm-smoke-pg-$RUN_ID"
APP="hm-smoke-app-$RUN_ID"

# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------

step() { printf '\n==> %s\n' "$*"; }
pass() { printf 'PASS  %s\n' "$1"; }
fail() {
  printf 'FAIL  %s: %s\n' "$1" "$2"
  if [ "${GITHUB_ACTIONS:-}" = "true" ]; then printf '::error title=image smoke::%s: %s\n' "$1" "$2"; fi
  FAILED+=("$1")
}
die() {
  fail "$1" "$2"
  finish
}

print_server_log() {
  [ "${GITHUB_ACTIONS:-}" = "true" ] && echo "::group::Server log"
  if [ "$MODE" = "docker" ] && docker container inspect "$APP" >/dev/null 2>&1; then
    docker logs "$APP" 2>&1 || true
  elif [ -s "$SERVER_LOG" ]; then
    cat "$SERVER_LOG"
  else
    echo "(the server wrote no log)"
  fi
  [ "${GITHUB_ACTIONS:-}" = "true" ] && echo "::endgroup::"
  return 0
}

# shellcheck disable=SC2317 # called by the EXIT trap
cleanup() {
  if [ -n "$SERVER_PID" ]; then kill "$SERVER_PID" 2>/dev/null || true; fi
  if [ "$MODE" = "docker" ]; then
    docker rm -f "$APP" "$PG" >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

finish() {
  echo
  if [ "${#FAILED[@]}" -eq 0 ]; then
    echo "Image smoke: every check passed."
    exit 0
  fi
  print_server_log
  echo "Image smoke: ${#FAILED[@]} check(s) failed: ${FAILED[*]}"
  exit 1
}

# ---------------------------------------------------------------------------
# fly.toml, read with a TOML parser. The release command is split the way
# flyctl splits it (shlex) and replaces the image's CMD, as on Fly.
# ---------------------------------------------------------------------------

fly_toml() {
  python3 - "$FLY_TOML" "$1" <<'PY'
import shlex, sys
try:
    import tomllib
except ModuleNotFoundError:
    sys.exit("image-smoke: reading fly.toml needs Python 3.11 or later (tomllib).")
with open(sys.argv[1], "rb") as f:
    config = tomllib.load(f)
if sys.argv[2] == "release":
    command = config.get("deploy", {}).get("release_command")
    if not command:
        sys.exit("image-smoke: fly.toml has no [deploy] release_command.")
    parts = shlex.split(command)
else:
    parts = [f"{key}={value}" for key, value in config.get("env", {}).items()]
sys.stdout.write("".join(part + "\0" for part in parts))
PY
}

RELEASE=()
while IFS= read -r -d '' part; do RELEASE+=("$part"); done < <(fly_toml release)
FLY_ENV=()
while IFS= read -r -d '' part; do FLY_ENV+=("$part"); done < <(fly_toml env)
[ "${#RELEASE[@]}" -gt 0 ] || { echo "image-smoke: could not read the release command from $FLY_TOML" >&2; exit 1; }

# ---------------------------------------------------------------------------
# The environment, as Fly gives it: fly.toml's [env], then the secrets.
# ---------------------------------------------------------------------------

secret() { openssl rand -hex 32; }
BFF_SECRET="$(secret)"
LISTED_EMAIL="smoke-listed-$RUN_ID@example.com"
UNLISTED_EMAIL="smoke-unlisted-$RUN_ID@example.com"

if [ "$MODE" = "docker" ]; then
  DATABASE_URL="postgresql://postgres@$PG:5432/$DB_NAME"
  ADMIN_URL=""
else
  ADMIN_URL="${SMOKE_ADMIN_DATABASE_URL:-postgresql://postgres@localhost:5432/postgres}"
  DATABASE_URL="${ADMIN_URL%/*}/$DB_NAME"
fi

ENV_PAIRS=(
  "${FLY_ENV[@]}"
  "DATABASE_URL=$DATABASE_URL"
  "JWT_ACCESS_SECRET=$(secret)"
  "JWT_REFRESH_SECRET=$(secret)"
  "BFF_SECRET=$BFF_SECRET"
  "CORS_ORIGIN=https://hovimestari-smoke.example.com"
  "FRONTEND_URL=https://hovimestari-smoke.example.com"
  "SIGNUP_ALLOWED_EMAILS=$LISTED_EMAIL"
  "MCP_WRITES_ENABLED=true"
  "OFF_BASE_URL=http://127.0.0.1:9"
)
if [ "$MODE" = "local" ]; then
  # fly.toml's PORT may be taken on a workstation. The image keeps fly.toml's.
  ENV_PAIRS+=("PORT=${SMOKE_LOCAL_PORT:-3999}")
fi
ENV_FILE="$WORK/server.env"
( umask 077 && printf '%s\n' "${ENV_PAIRS[@]}" >"$ENV_FILE" )

# Runs a command where the server runs, with the server's environment: in a
# fresh container of the image, or in the repository root, which the image's
# WORKDIR mirrors. Local runs start from an empty environment, as a container
# does, so nothing in the caller's shell leaks in.
#   in_target [-e KEY=VALUE | -v SRC:DST:ro]... -- COMMAND...
in_target() {
  local docker_args=() env_args=()
  while [ "$1" != "--" ]; do
    case "$1" in
      -e) docker_args+=(-e "$2"); env_args+=("$2") ;;
      -v) docker_args+=(-v "$2") ;;
    esac
    shift 2
  done
  shift
  if [ "$MODE" = "docker" ]; then
    docker run --rm --network "$NET" --env-file "$ENV_FILE" ${docker_args[@]+"${docker_args[@]}"} "$IMAGE" "$@"
  else
    (cd "$ROOT" && env -i "PATH=$PATH" "HOME=$HOME" "${ENV_PAIRS[@]}" ${env_args[@]+"${env_args[@]}"} "$@")
  fi
}

# ---------------------------------------------------------------------------
# HTTP checks against a running server at a base URL. Used by both paths.
# ---------------------------------------------------------------------------

# request METHOD URL [curl args...] -> sets STATUS and BODY
request() {
  local method="$1" url="$2"
  shift 2
  BODY="$(curl -sS -o - -w '\n%{http_code}' -X "$method" --max-time 10 "$@" "$url" 2>&1)" || true
  STATUS="${BODY##*$'\n'}"
  BODY="${BODY%$'\n'*}"
}

expect() { # name expected-status expected-body-substring
  local name="$1" want_status="$2" want_body="$3"
  if [ "$STATUS" = "$want_status" ] && [[ "$BODY" == *"$want_body"* ]]; then
    pass "$name"
  else
    # Cut short: a body can be long, and a token from this throwaway server is no use in a log.
    fail "$name" "expected $want_status with $want_body, got $STATUS: ${BODY:0:200}"
  fi
}

register() { # email
  request POST "$BASE/api/v1/auth/register" \
    -H 'Content-Type: application/json' \
    -H "X-Bff-Secret: $BFF_SECRET" \
    -H 'X-Client-Ip: 203.0.113.10' \
    --data "{\"email\":\"$1\",\"password\":\"$(openssl rand -hex 12)\"}"
}

check_server() {
  BASE="$1"
  step "Checking the server at $BASE"

  request GET "$BASE/livez"
  expect "GET /livez answers 200" 200 '"status":"ok"'

  request GET "$BASE/health"
  expect "GET /health reaches the database" 200 '{"status":"ok","db":"ok"}'

  request GET "$BASE/api/v1/auth/providers"
  expect "GET /api/v1/auth/providers says Google and password reset are off" 200 '{"google":false,"passwordReset":false}'

  request POST "$BASE/api/v1/auth/forgot-password" -H 'Content-Type: application/json' --data "{\"email\":\"$LISTED_EMAIL\"}"
  expect "POST /api/v1/auth/forgot-password answers 404 password_reset_unavailable" 404 '"code":"password_reset_unavailable"'
  if grep -q 'password reset mail: off' < <(server_log); then
    pass "the boot log says 'password reset mail: off'"
  else
    fail "the boot log says 'password reset mail: off'" "no such line in the server's log"
  fi

  local mcp_body='{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
  request POST "$BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' --data "$mcp_body"
  expect "POST /mcp without a key is refused" 401 ""

  request POST "$BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
    -H "Authorization: Bearer hovi_mcp_$(openssl rand -hex 20)" --data "$mcp_body"
  expect "POST /mcp with an unknown key is refused" 401 "invalid_token"

  request POST "$BASE/mcp" -H 'Content-Type: application/json' -H 'Origin: https://example.com' --data "$mcp_body"
  expect "POST /mcp from a browser Origin is refused" 403 "forbidden"

  # The sign-up list.
  register "$LISTED_EMAIL"
  expect "sign-up of the listed address answers 201" 201 '"accessToken"'
  register "$UNLISTED_EMAIL"
  expect "sign-up of an unlisted address answers 403 sign_up_closed" 403 '"code":"sign_up_closed"'
  if grep -q 'sign-up: 1 address listed' < <(server_log); then
    pass "the boot log says 'sign-up: 1 address listed'"
  else
    fail "the boot log says 'sign-up: 1 address listed'" "no such line in the server's log"
  fi
}

server_log() {
  if [ "$MODE" = "docker" ]; then docker logs "$APP" 2>&1; else cat "$SERVER_LOG"; fi
}

# ---------------------------------------------------------------------------
# The run
# ---------------------------------------------------------------------------

command -v python3 >/dev/null || { echo "image-smoke needs python3" >&2; exit 1; }
command -v curl >/dev/null || { echo "image-smoke needs curl" >&2; exit 1; }

if [ "$MODE" = "docker" ]; then
  command -v docker >/dev/null || { echo "image-smoke needs Docker, or --local" >&2; exit 1; }
  if [ -z "$IMAGE" ]; then
    IMAGE="hovimestari-backend:smoke"
    step "Building apps/backend/Dockerfile from the repository root, runtime stage"
    docker build -f "$ROOT/apps/backend/Dockerfile" -t "$IMAGE" "$ROOT" || die "image builds" "docker build failed"
  fi
  pass "image $IMAGE exists ($(docker image inspect -f '{{.Size}}' "$IMAGE" | awk '{printf "%.0f MB", $1/1000000}'))"

  step "Starting Postgres 16"
  docker network create "$NET" >/dev/null
  docker run -d --name "$PG" --network "$NET" -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null
  for _ in $(seq 1 60); do
    # Over TCP: the image's first-start server listens on its socket only, then restarts.
    docker exec "$PG" pg_isready -h 127.0.0.1 -U postgres -q 2>/dev/null && break
    sleep 1
  done
  for _ in $(seq 1 30); do
    docker exec "$PG" psql -h 127.0.0.1 -U postgres -q -c "CREATE DATABASE $DB_NAME TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'" 2>/dev/null && break
    sleep 1
  done
  docker exec "$PG" psql -U postgres -lqt | cut -d'|' -f1 | grep -qw "$DB_NAME" || die "Postgres 16 starts" "could not create $DB_NAME"
else
  [ -f "$ROOT/apps/backend/dist/index.js" ] || { echo "image-smoke --local needs a production build: run pnpm build" >&2; exit 1; }
  step "Making a fresh $DB_NAME on ${ADMIN_URL%/*}"
  psql "$ADMIN_URL" -q -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS $DB_NAME WITH (FORCE)" \
    -c "CREATE DATABASE $DB_NAME TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'" || die "fresh database" "psql failed"
fi
pass "fresh database $DB_NAME"

step "Release command from fly.toml: ${RELEASE[*]}"
if in_target -e RELEASE_COMMAND=1 -- "${RELEASE[@]}"; then
  echo # drizzle-kit ends its last line without a newline
  pass "release command migrates a fresh database"
else
  die "release command migrates a fresh database" "it exited non-zero, so Fly would stop the deploy here"
fi

step "Booting the server with NODE_ENV=production"
if [ "$MODE" = "docker" ]; then
  docker run -d --name "$APP" --network "$NET" --env-file "$ENV_FILE" -p 127.0.0.1::3000 "$IMAGE" >/dev/null
  BASE_URL="http://$(docker port "$APP" 3000/tcp | head -n1)"
else
  (cd "$ROOT" && exec env -i "PATH=$PATH" "HOME=$HOME" "${ENV_PAIRS[@]}" node apps/backend/dist/index.js) >"$SERVER_LOG" 2>&1 &
  SERVER_PID=$!
  BASE_URL="http://127.0.0.1:${SMOKE_LOCAL_PORT:-3999}"
fi
up=""
for _ in $(seq 1 60); do
  if curl -fsS --max-time 2 "$BASE_URL/livez" >/dev/null 2>&1; then up=1; break; fi
  if [ "$MODE" = "docker" ]; then
    [ "$(docker inspect -f '{{.State.Running}}' "$APP")" = "true" ] || break
  else
    kill -0 "$SERVER_PID" 2>/dev/null || break
  fi
  sleep 1
done
[ -n "$up" ] || die "server boots in production mode" "no answer on /livez within 60 seconds, or the process exited"
pass "server boots in production mode"

check_server "$BASE_URL"

step "Runtime checks inside the target"
# shellcheck disable=SC2016 # JavaScript, expanded by node, not the shell
icu_script='
const month = new Intl.DateTimeFormat("fi", { month: "long", timeZone: "Europe/Helsinki" }).format(new Date(Date.UTC(2026, 0, 15, 12)));
const sorted = ["ö", "z", "a", "ä"].sort(new Intl.Collator("fi").compare).join("");
console.log(`month=${month} collation=${sorted}`);
process.exit(month === "tammikuu" && sorted === "azäö" ? 0 : 1);'
if out="$(in_target -- node -e "$icu_script" 2>&1)"; then
  pass "full ICU: Finnish January and collation ($out)"
else
  fail "full ICU: Finnish January and collation" "$out"
fi

if [ "$MODE" = "docker" ]; then fineli_dir="/fineli-fixture"; else fineli_dir="$FIXTURE"; fi
if out="$(in_target -v "$FIXTURE:/fineli-fixture:ro" -- \
  node apps/backend/dist/scripts/fineliImport/index.js "$fineli_dir" --dry-run 2>&1)"; then
  pass "Fineli import dry run on the test fixtures"
  printf '%s\n' "$out" | sed 's/^/      /'
else
  fail "Fineli import dry run on the test fixtures" "$out"
fi

# Without a terminal the command refuses before it reads anything. This proves
# the built command is in the image and loads with production's environment.
if out="$(in_target -- node apps/backend/dist/scripts/setPassword/index.js "$LISTED_EMAIL" </dev/null 2>&1)"; then
  fail "set-password refuses without a terminal" "it exited 0: $out"
elif [[ "$out" == *"Run this in a terminal"* ]]; then
  pass "set-password refuses without a terminal"
else
  fail "set-password refuses without a terminal" "$out"
fi

finish
