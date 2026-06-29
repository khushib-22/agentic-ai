#!/usr/bin/env bash
# PostToolUse hook: rebuild the code-review-graph after writes, with a 60-second debounce.
# Without debounce, scaffolding a new app fires 20-30 back-to-back rebuilds that hammer
# disk I/O. The lock file's mtime is the last-completed-rebuild timestamp.
set -uo pipefail

LOCK="/tmp/crg-update-$(echo "$CLAUDE_PROJECT_DIR" | tr '/' '-').lock"
NOW=$(date +%s)

if [ -f "$LOCK" ]; then
  MTIME=$(stat -c %Y "$LOCK" 2>/dev/null || stat -f %m "$LOCK" 2>/dev/null || echo 0)
  AGE=$(( NOW - MTIME ))
  [ "$AGE" -lt 60 ] && exit 0   # rebuilt within the last 60s — skip
fi

touch "$LOCK"

cd "$CLAUDE_PROJECT_DIR" 2>/dev/null || exit 0
[ -d .code-review-graph ] || exit 0

CRG="/home/sg/.local/crg/bin/code-review-graph"
command -v "$CRG" >/dev/null 2>&1 || CRG="$(command -v code-review-graph 2>/dev/null || true)"
[ -z "$CRG" ] && exit 0

"$CRG" update --brief >/dev/null 2>&1 || true
