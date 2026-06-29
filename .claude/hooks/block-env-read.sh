#!/usr/bin/env bash
# PreToolUse hook (matcher: Bash only): block shell commands that read real .env files.
# Read/Write/Edit on .env paths are covered by permissions.deny rules in settings.json.
# This hook handles the Bash case (cat, grep, etc.) which deny rules can't express.
# Allows .env.example / .env.sample / .env.template / .env.dist (those are safe).
set -euo pipefail
input="$(cat)"

deny() {
  jq -nc --arg r "$1" \
    '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}

cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // ""')"

if printf '%s' "$cmd" | grep -qiE '\.env(\.[A-Za-z0-9_.-]+)?([[:space:]"'"'"';&|]|$)' \
   && ! printf '%s' "$cmd" | grep -qiE '\.env\.(example|sample|template|dist)' \
   && printf '%s' "$cmd" | grep -qiE '\b(cat|less|more|head|tail|grep|egrep|fgrep|rg|ag|xxd|od|nl|strings|tac|bat|view|printenv|cp|mv|scp|curl|nc)\b'; then
  deny "Reading/copying a real .env via shell is blocked. Use .env.example; never echo, cat, or exfiltrate secrets."
fi

exit 0
