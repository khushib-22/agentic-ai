#!/usr/bin/env bash
# Create (or switch to) a feature/fix branch in the project — like normal dev flow.
# Deterministic; creates the branch only (NEVER commits — committing is suggested + asked).
#
#   feature-branch.sh <feat|fix|chore|refactor> <slug> [project-root]
#
# e.g. feature-branch.sh feat edit-note /abs/notes-app  →  branch feat/edit-note
set -uo pipefail
TYPE="${1:-feat}"
SLUG="${2:-}"
ROOT="${3:-$PWD}"
[ -z "$SLUG" ] && { echo "usage: feature-branch.sh <feat|fix|chore|refactor> <slug> [root]" >&2; exit 1; }
case "$TYPE" in feat|fix|chore|refactor) ;; *) TYPE=feat ;; esac

# normalize slug → kebab-case
SLUG="$(printf '%s' "$SLUG" | tr '[:upper:]' '[:lower:]' | tr ' _' '--' | tr -cd 'a-z0-9-' | sed 's/--*/-/g; s/^-//; s/-$//')"
BR="$TYPE/$SLUG"

[ -d "$ROOT/.git" ] || git -C "$ROOT" init -q
cur="$(git -C "$ROOT" branch --show-current 2>/dev/null || true)"
if [ "$cur" = "$BR" ]; then
  echo "already on $BR"
elif git -C "$ROOT" show-ref --verify --quiet "refs/heads/$BR" 2>/dev/null; then
  git -C "$ROOT" checkout -q "$BR" && echo "switched to $BR"
else
  ( git -C "$ROOT" checkout -q -b "$BR" 2>/dev/null || git -C "$ROOT" switch -q -c "$BR" ) && echo "created $BR"
fi
