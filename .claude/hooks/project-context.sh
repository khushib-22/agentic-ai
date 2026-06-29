#!/usr/bin/env bash
# SessionStart hook: orient the agent on the project's context automatically (no command).
#  - map present            → point the model at it (+ graph if built)
#  - config present, no map  → build the map first
#  - no config (existing repo) → ADOPT: detect real stack, write config, build map
set -euo pipefail
root="${CLAUDE_PROJECT_DIR:-$PWD}"
map="$root/.agentic/PROJECT-MAP.md"
manifest="$root/.agentic/project.yaml"
graphdb="$root/.code-review-graph"

emit() { jq -nc --arg c "$1" '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:$c}}'; }

graph_note=""
[ -d "$graphdb" ] && graph_note=" A code-review-graph is built — prefer its MCP tools (blast-radius, impact, semantic search) over reading the tree."

if [ -f "$map" ]; then
  emit "Project context available — READ .agentic/PROJECT-MAP.md first for whole-project orientation (stack, modules, entry points, data + API surface) before grepping or reading files.${graph_note} Keep context fresh as structure changes (context-mapper)."
elif [ -f "$manifest" ]; then
  emit "Agentic config present but .agentic/PROJECT-MAP.md is missing. Before substantive work, have the context-mapper agent build PROJECT-MAP.md (project-context skill)${graph_note}, then refer to it."
else
  emit "No agentic context here (likely an existing project). ADOPT before substantive work via the context-mapper agent: (1) detect the REAL stack from package.json/go.mod/requirements.txt/prisma etc. and write .agentic/project.yaml from what EXISTS — do NOT impose default stack; (2) build .agentic/PROJECT-MAP.md (and the code-review-graph if the repo is git-tracked). Then proceed."
fi
exit 0
  