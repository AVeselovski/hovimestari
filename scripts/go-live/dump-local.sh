#!/usr/bin/env bash
# scripts/go-live/dump-local.sh: dumps the local database for the move to
# production, in the one format the restore reads.
#
#   scripts/go-live/dump-local.sh ~/hovimestari-local.sql
#
# By default it runs pg_dump and psql inside the compose container (service
# `db`, database `hovimestari`, user `postgres`), so pg_dump is the
# container's own Postgres 16. To dump a Postgres that is not in Docker, set
# GO_LIVE_SOURCE_URL to its connection URL. GO_LIVE_PG_DUMP and GO_LIVE_PSQL
# then name the pg_dump and psql to use (default: the ones on PATH). The
# flags are the same either way.
#
# Before it dumps, it compares the database's applied migrations with the
# journal in this checkout and refuses a database that is behind it or ahead
# of it. It writes the dump to a file beside the target and renames it only
# when pg_dump succeeded, so a file at the target is always a whole dump. It
# never prints a connection URL. Runs on the bash a Mac ships (3.2).

set -euo pipefail

fail() {
  printf 'dump-local: %s\n' "$1" >&2
  exit 1
}
say() {
  printf 'dump-local: %s\n' "$1" >&2
}

[ "$#" -eq 1 ] || fail "Give the file to write, outside the repository: scripts/go-live/dump-local.sh ~/hovimestari-local.sql"

ROOT="$(cd "$(dirname "$0")/../.." && pwd -P)"
JOURNAL="$ROOT/apps/backend/drizzle/migrations/meta/_journal.json"
OUT="$1"
OUT_DIR="$(dirname "$OUT")"
[ -d "$OUT_DIR" ] || fail "The folder $OUT_DIR does not exist."
# Physical paths on both sides, so a symlink cannot lead the dump into the repository.
OUT_DIR="$(cd "$OUT_DIR" && pwd -P)"
OUT="$OUT_DIR/$(basename "$OUT")"
case "$OUT_DIR/" in
  "$ROOT"/*) fail "Write the dump outside the repository. It holds your password hash and must never be committed." ;;
esac

# pg_dump and psql read --version only as their first argument, so it has a
# function of its own. Every other call puts the connection first and the
# rest after it. Only the dump itself writes to standard output.
#
# The design's flags: plain SQL, objects owned by whoever restores them, no
# grants, no comments (COMMENT ON EXTENSION needs the extension's owner).
DUMP_FLAGS="--format=plain --no-owner --no-privileges --no-comments --encoding=UTF8"

cd "$ROOT"
if [ -n "${GO_LIVE_SOURCE_URL:-}" ]; then
  say "source: the database GO_LIVE_SOURCE_URL names"
  pg_dump_version() { "${GO_LIVE_PG_DUMP:-pg_dump}" --version; }
  run_pg_dump() { "${GO_LIVE_PG_DUMP:-pg_dump}" --dbname="$GO_LIVE_SOURCE_URL" "$@"; }
  run_psql() { "${GO_LIVE_PSQL:-psql}" --dbname="$GO_LIVE_SOURCE_URL" -X -q -A -t -v ON_ERROR_STOP=1 "$@"; }
else
  command -v docker >/dev/null 2>&1 || fail "Docker is not installed or not on PATH. Install Docker Desktop and run this again."
  docker info >/dev/null 2>&1 || fail "Docker is not running. Start Docker Desktop and run this again."
  docker compose ps --status running --services 2>/dev/null | grep -qx db \
    || fail "The local database is not running. Run pnpm db:up and run this again."
  say "source: database hovimestari in the compose service db"
  # -T: no terminal, so the dump keeps its line ends. </dev/null: no tool
  # reads this terminal. docker compose exec passes the tool's exit code back.
  pg_dump_version() { docker compose exec -T db pg_dump --version </dev/null; }
  run_pg_dump() { docker compose exec -T db pg_dump --username=postgres --dbname=hovimestari "$@" </dev/null; }
  run_psql() {
    docker compose exec -T db psql --username=postgres --dbname=hovimestari -X -q -A -t -v ON_ERROR_STOP=1 "$@" </dev/null
  }
fi

# pg_dump must be Postgres 16, the server's major on both sides. A newer one
# writes settings Postgres 16 refuses.
DUMP_VERSION="$(pg_dump_version)" || fail "pg_dump did not run."
say "pg_dump: $DUMP_VERSION"
DUMP_MAJOR="$(printf '%s\n' "$DUMP_VERSION" | sed -E 's/^[^0-9]*([0-9]+).*/\1/')"
[ "$DUMP_MAJOR" = "16" ] || fail "pg_dump must be version 16, the version of both databases. This one is $DUMP_MAJOR."

# The migrations: the database must be exactly at this checkout's journal.
LOCAL="$(run_psql -c "SELECT count(*) || ' ' || coalesce(max(created_at), 0) FROM drizzle.__drizzle_migrations")" \
  || fail "Could not read the database's migrations table. If the database has never been migrated, run pnpm --filter @hovimestari/backend db:migrate and run this again."
LOCAL_COUNT="${LOCAL%% *}"
LOCAL_LATEST="${LOCAL##* }"
JOURNAL_LINE="$(node -e 'const j = require(process.argv[1]); const e = j.entries; process.stdout.write(e.length + " " + e[e.length - 1].when + " " + e[e.length - 1].tag);' "$JOURNAL")" \
  || fail "Could not read the migrations journal at $JOURNAL."
JOURNAL_COUNT="$(printf '%s' "$JOURNAL_LINE" | cut -d' ' -f1)"
JOURNAL_LATEST="$(printf '%s' "$JOURNAL_LINE" | cut -d' ' -f2)"
JOURNAL_TAG="$(printf '%s' "$JOURNAL_LINE" | cut -d' ' -f3)"
BRANCH="$(git -C "$ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)"
say "checkout: branch $BRANCH, $JOURNAL_COUNT migrations, the latest $JOURNAL_TAG created at $JOURNAL_LATEST"
say "database: $LOCAL_COUNT migrations applied, the latest created at $LOCAL_LATEST"
if [ "$LOCAL_LATEST" -gt "$JOURNAL_LATEST" ] || [ "$LOCAL_COUNT" -gt "$JOURNAL_COUNT" ]; then
  fail "The database has a migration this checkout does not have. It came from a branch that is not merged. Do not move this database. Ask for help."
fi
if [ "$LOCAL_LATEST" -lt "$JOURNAL_LATEST" ] || [ "$LOCAL_COUNT" -lt "$JOURNAL_COUNT" ]; then
  fail "The database is behind this checkout. Run pnpm --filter @hovimestari/backend db:migrate and run this again."
fi
[ "$BRANCH" = "master" ] || say "note: this checkout is on $BRANCH, not master. The move must use master."

# The dump holds password hashes: readable by this user only.
umask 077
PARTIAL="$OUT.partial"
rm -f "$PARTIAL"
# An interrupt leaves no partial dump behind.
trap 'rm -f "$PARTIAL"; exit 130' INT TERM HUP
# shellcheck disable=SC2086 # DUMP_FLAGS is a fixed list of words.
if ! run_pg_dump $DUMP_FLAGS >"$PARTIAL"; then
  rm -f "$PARTIAL"
  fail "pg_dump failed. Nothing was written. Its message is above."
fi
mv "$PARTIAL" "$OUT"
trap - INT TERM HUP
say "wrote $OUT ($(wc -c <"$OUT" | tr -d ' ') bytes, $(wc -l <"$OUT" | tr -d ' ') lines)"
