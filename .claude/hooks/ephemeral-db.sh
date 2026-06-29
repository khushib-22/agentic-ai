#!/usr/bin/env bash
# Throwaway Postgres for the verify phase. Deterministic, auto-teardown.
#   ephemeral-db.sh up    → start container, print DATABASE_URL as the LAST stdout line
#   ephemeral-db.sh down  → stop + remove it
# Exit 3 if Docker's daemon isn't reachable → caller falls back to "suggest + ask".
set -uo pipefail
NAME="agentic-verify-db"
PORT="${VERIFY_DB_PORT:-55432}"
IMG="postgres:16-alpine"
cmd="${1:-up}"

docker info >/dev/null 2>&1 || { echo "DOCKER_UNAVAILABLE" >&2; exit 3; }

case "$cmd" in
  up)
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    docker run -d --name "$NAME" \
      -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=app \
      -p "$PORT:5432" "$IMG" >/dev/null 2>&1 || { echo "DB_START_FAILED" >&2; exit 4; }
    for _ in $(seq 1 30); do
      docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break
      sleep 1
    done
    echo "postgresql://postgres:postgres@localhost:${PORT}/app"   # ← last line = DATABASE_URL
    ;;
  down)
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    echo "removed $NAME"
    ;;
  *) echo "usage: ephemeral-db.sh up|down" >&2; exit 1 ;;
esac
