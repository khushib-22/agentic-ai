#!/usr/bin/env bash
# PostToolUse hook: records agent/skill loads and STATE.md changes to .agentic/events.log.
# Fires async on Read (agent/skill detection) and Write|Edit (board updates).
set -uo pipefail

input="$(cat)"
tool="$(printf '%s' "$input" | jq -r '.tool_name // ""')"
fp="$(printf '%s'   "$input" | jq -r '.tool_input.file_path // ""')"
ts="$(date '+%H:%M:%S')"

ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"
LOG="$ROOT/.agentic/events.log"
STATE="$ROOT/STATE.md"

case "$tool" in
  Read)
    if [[ "$fp" =~ \.claude/agents/([^/]+)\.md$ ]]; then
      printf '%s AGENT %s\n' "$ts" "${BASH_REMATCH[1]}" >> "$LOG"
    elif [[ "$fp" =~ \.claude/skills/([^/]+)\.md$ ]]; then
      printf '%s SKILL %s\n' "$ts" "${BASH_REMATCH[1]}" >> "$LOG"
    fi
    ;;
  Write|Edit)
    if [[ "$fp" =~ (^|/)STATE\.md$ ]] && [ -f "$STATE" ]; then
      task_line=$(awk -F'|' '
        /in-progress/ {
          gsub(/^[[:space:]]+|[[:space:]]+$/, "", $2)
          gsub(/^[[:space:]]+|[[:space:]]+$/, "", $3)
          sub(/`[^`]*`/, "", $3)
          printf "%s: %s", $2, substr($3,1,45)
          exit
        }
      ' "$STATE" 2>/dev/null)
      [ -n "$task_line" ] \
        && printf '%s BOARD %s\n' "$ts" "$task_line" >> "$LOG" \
        || printf '%s BOARD updated\n' "$ts" >> "$LOG"
    fi
    ;;
esac

exit 0
