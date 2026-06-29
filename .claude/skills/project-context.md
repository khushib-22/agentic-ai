---
name: project-context
domain: infra
description: Build and maintain a token-efficient whole-project map (.agentic/PROJECT-MAP.md), and adopt existing projects by detecting their real stack. Use on entering a project, after structural changes, or when an agent needs orientation before reading files.
owner_agents: [context-mapper]
---

# Skill: Project Context

The goal: give any agent **whole-project understanding cheaply**. Instead of grepping and
re-reading the tree on every task, agents read one concise map first and only open the
specific files a task touches. This is the token-reduction layer — orientation, not a dump.

## The artifact — `.agentic/PROJECT-MAP.md`

Keep it **dense and short** (a map, not the territory). Target ≤ ~250 lines even for big repos.

```markdown
# PROJECT MAP — <name>   (updated: <date>, commit: <sha>)

## Project tree
<a real directory tree (depth ~3, no node_modules/.git) — the bootstrap seeds this; keep it current>

## Stack
<language(s) · runtime · framework(s) · db/orm · key libs>   ← detected, not assumed

## Layout
<one line per top-level area: path — what lives there (e.g. server/ — Express API; client/ — Vite SPA)>

## Modules / domains
<name — responsibility — key files — depends on → [other modules]>   ← the "graph", in prose

## Entry points
<server bootstrap, client entry, CLI, cron, workers — file:purpose>

## Data model
<models/tables + their relations, one line each>

## API surface
<METHOD /path — purpose — auth>   (group; summarize if large)

## Conventions
<naming, error shape, validation lib, import style — pulled FROM the code>

## Where to change X
<task → the file(s)/module to touch — the "blast radius" cheat-sheet>
```

## How to build it (cheap, structural)

1. **Detect the stack from manifests, not guesses:** `package.json` (deps/scripts), `go.mod`,
   `requirements.txt`/`pyproject.toml`, `Cargo.toml`, `*.csproj`, `composer.json`, plus
   `tsconfig`, framework configs (`next.config`, `vite.config`, `nest-cli.json`), `prisma/schema.prisma`.
2. **Map structure with breadth-first globbing**, not full reads: list top-level dirs, then
   one level into `src`. Read only entry files + index/route files to learn the module graph.
3. **Derive the module graph** from imports between top-level folders (who imports whom) —
   record it as `depends on →` lines. Don't trace every call; capture the shape.
4. **Summarize data model + API** from `schema.prisma` / model files and route/controller files.
5. **Lift conventions from the code itself** (error shape, validation lib, naming) — these
   override manifest defaults for an existing repo.

## Incremental updates (keep it fresh, stay cheap)

- After scaffolding, after a new module/endpoint/model, or at the end of an `/implement` run,
  **update only the affected sections** — don't rebuild the whole map.
- Stamp the `updated:`/`commit:` line so staleness is visible.

## Adopt mode (existing project, no `.claude/`)

When entering a project that has no agentic config:
1. Detect the real stack (above) and **write `.agentic/project.yaml` from what EXISTS** —
   never impose the system defaults onto an existing codebase.
2. Build `PROJECT-MAP.md`.
3. Leave the existing source untouched; you're indexing, not refactoring.

## Use the graph BEFORE editing — the token-saving rule (REQUIRED when a graph exists)

This is where the token reduction actually happens. **Before editing or decomposing a change
on an existing project, scope it with the graph instead of grepping/reading the tree.** Every
editing agent (orchestrator, api-generator, db, ui-builder, auth) does this first.

If `context.graph` is on and the `code-review-graph` MCP is available, call — in order of usefulness:
- **`get_impact_radius`** — for the symbol/file you're about to change → its callers, dependents, tests. Edit only these.
- **`get_minimal_context`** / **`get_review_context`** — the smallest file set needed to make/review the change.
- **`semantic_search_nodes`** — find where a concept lives without reading the tree.
- **`get_architecture_overview`** / **`query_graph`** / **`traverse_graph`** — orientation / relationships.

Then **read only the files the graph returns** — not the whole module, not the tree. After the
change, the PostToolUse hook runs `code-review-graph update` so the graph stays current.

**Fallback (no graph / non-git / tool absent):** use `PROJECT-MAP.md`'s module graph + "where
to change X" to scope, then open just those files. Never blanket-read the tree when a map exists.

## Checklist before done

- [ ] `.agentic/PROJECT-MAP.md` exists, dense, ≤ ~250 lines, with the sections above.
- [ ] Stack + conventions reflect the **actual** code (especially for adopted repos).
- [ ] Module graph (`depends on →`) and "where to change X" present.
- [ ] `updated:`/`commit:` stamp set. Only changed sections touched on refresh.
- [ ] Adopt: `project.yaml` written from reality; no source files modified.
