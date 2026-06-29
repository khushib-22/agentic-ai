# Agentic System — Session Entry Point

Claude Code reads this file first on every session. It is the single source of truth for
how this project's agentic build system behaves.

## What this is

A spec-driven build system. You write a feature spec or type a slash command; the
**orchestrator** decomposes it into tasks, routes each to the right **agent**, which runs
the matching **skills**, and every output passes a **quality gate** before it's marked
done. Nothing manual in between.

## On every session, before doing anything

1. **Load the manifest** — read [.agentic/project.yaml](../.agentic/project.yaml). It
   defines the stack, conventions, paths, and quality gates. All agents and skills assume
   it. Never hardcode stack choices that contradict it.
   - **Stack precedence:** if the prompt/spec names a stack (a framework, language, DB,
     etc.), **use what the prompt says**. Otherwise use the manifest defaults: **Node.js +
     TypeScript (Express REST API)** backend · **PostgreSQL + Prisma** · **React + TypeScript
     (Vite SPA)** frontend. The build splits into **independent** `server/` (Express) +
     `client/` (React) apps — each separately deployable, owning its own types/validation;
     **no `shared/` package, no root workspace** (the REST API is the contract).
   - **Resolve the build root first.** All generated application code is written **under
     the build root** — every `paths` entry (api, db, components, tests, …) is joined onto
     it, e.g. `<build-root>/src/server/api`. Create the folder if missing. The control
     plane (`.claude/`, `.agentic/`, `STATE.md`, `specs/`) always stays next to this
     manifest, never under the build root.
   - **Picking the build root, in priority order:**
     1. **A target named in the prompt/spec** — e.g. "build it **in ./my-app**" or
        "into apps/web". Use that path (relative to this repo) as the build root for the
        run, overriding the manifest. This is how you build into a specific subfolder without
        editing any file — just name it.
     2. Otherwise, `build.root` from [.agentic/project.yaml](../.agentic/project.yaml).
        This config (at the repo root) applies to **every subfolder** of this project, so each
        app you build as a subfolder reuses the same agents/skills/commands — no copies needed.
2. **Load project context** — for whole-project understanding cheaply (the SessionStart hook
   tells you which case applies):
   - **Context exists** (`.agentic/PROJECT-MAP.md` and/or a built `code-review-graph`) →
     **REQUIRED: scope before you read.** Before editing/decomposing any change, call the
     graph's `get_impact_radius` / `get_minimal_context` MCP tools (or use PROJECT-MAP's module
     graph) to get the affected file set, and **open only those files** — never blanket-read or
     grep the tree. This is where the token saving actually happens.
   - **Existing project, no `.claude/`** → **adopt** via [context-mapper](agents/context-mapper.md):
     detect the **real** stack, write `project.yaml` from what exists (never impose defaults),
     build the map (+ graph if git-tracked). Then proceed.
   - **New project** → context-mapper builds the map/graph as part of setup.
     This is automatic ([project-context](skills/project-context.md)) — no command. Keep it fresh
     as structure changes.
3. **Check the board** — read [STATE.md](../STATE.md). It tracks every task as
   `pending → in-progress → done`. Resume in-progress work; don't restart finished work;
   don't start new work that conflicts with an in-progress task.
4. **Honor the gates** — no code task is `done` until it passes
   [post-change-review](skills/post-change-review.md).

## How a request flows

```
/spec → specs/<feature>.md  →  /plan → STATE.md (pending)  →  /implement
      │                                                          │
      │                              pm-agent drives the board to done (get-shit-done):
      ▼                              dispatches FULL ready batches each cycle (parallel),
orchestrator-agent  ──decompose──▶   then ONE final lint/format pass, then reports.
                    tasks written to STATE.md (pending)
      │
      │  Parallel batches (orchestrator issues independent tasks in one Agent-call response):
      │
      ├─▶ [Batch 1 — alone]
      │     scaffold-agent        (scaffolding)  ── creates structure all others write into
      │
      ├─▶ [Batch 2 — parallel after scaffold]
      │     tooling-agent  ∥  docker-agent  ∥  docs-agent
      │     (root-config)     (infra)           (docs)    ── different dirs, no conflict
      │
      ├─▶ [Batch 3 — serial: schema before api]
      │     db-agent  →  api-generator-agent
      │
      ├─▶ [Batch 4 — parallel after api]
      │     auth-agent  ∥  ui-builder-agent
      │     (server-src)   (client-src)     ── server vs client, no overlap
      │
      ├─▶ [Batch 5 — parallel]
      │     test-agent  ∥  deploy-agent
      │
      └─▶ [Final gate — parallel]
            sonar-agent  ∥  security-agent
                  │
         PASS → STATE.md task = done
         BOUNCE → re-dispatch to owning agent (doesn't block other batches)
```

The orchestrator never writes feature code — it decomposes, routes, sequences, and keeps
STATE.md honest. Specialist agents do the work. sonar-agent guards the exit.

## Agents — WHO does the work

Each agent file in [agents/](agents/) declares its **category**, **trigger** (command or
task type), **skill references**, **input contract**, and **output contract** — the
orchestrator reads these to route, with no hardcoding.

| Agent                                                | Category | Owns                                                                    | Skills                         |
| ---------------------------------------------------- | -------- | ----------------------------------------------------------------------- | ------------------------------ |
| [context-mapper](agents/context-mapper.md)           | infra    | whole-project context (code-review-graph + PROJECT-MAP), adopt existing | project-context                |
| [pm-agent](agents/pm-agent.md)                       | infra    | the GOAL — drives to done, tracks progress, recommends next             | —                              |
| [orchestrator-agent](agents/orchestrator-agent.md)   | infra    | decomposition, routing, STATE.md                                        | —                              |
| [scaffold-agent](agents/scaffold-agent.md)           | infra    | folder structure, create FE+BE apps, scripts                            | scaffolding, ts-strict         |
| [tooling-agent](agents/tooling-agent.md)             | infra    | ESLint, Prettier, Husky, commit hooks                                   | dev-tooling, ts-strict         |
| [ui-builder-agent](agents/ui-builder-agent.md)       | frontend | React+Vite / Next.js UI, state, styling                                 | ui-integration, ts-strict      |
| [api-generator-agent](agents/api-generator-agent.md) | backend  | endpoints, validation, errors                                           | api-creation, ts-strict        |
| [db-agent](agents/db-agent.md)                       | backend  | schema, migrations, seeds, indexes                                      | db-schema, ts-strict           |
| [auth-agent](agents/auth-agent.md)                   | backend  | auth, JWT/session, role guards                                          | auth-patterns, ts-strict       |
| [docker-agent](agents/docker-agent.md)               | devops   | Dockerfiles (dev/stage/prod), compose                                   | docker-infra                   |
| [deploy-agent](agents/deploy-agent.md)               | devops   | CI, env, health, deploy                                                 | deployment                     |
| [test-agent](agents/test-agent.md)                   | quality  | unit / integration / E2E, coverage                                      | testing                        |
| [docs-agent](agents/docs-agent.md)                   | quality  | README, ARCHITECTURE, CONTRIBUTING, ADRs                                | documentation                  |
| [sonar-agent](agents/sonar-agent.md)                 | quality  | the quality gate (lint, types, Sonar)                                   | post-change-review, ts-strict  |
| [security-agent](agents/security-agent.md)           | quality  | deps, secrets, OWASP, authz, SAST                                       | security-scan, auth-patterns   |
| [logging-agent](agents/logging-agent.md)             | quality  | logging infra, health checks, metrics, METRICS.md                       | logging, monitoring, debugging |

The full lifecycle (project setup → release, FE + BE) is mapped in [WORKFLOW.md](../WORKFLOW.md).

## Skills — HOW it's done ([.claude/skills/](skills/))

Reusable execution knowledge. **Load a skill ONLY when the task matches its trigger** — never
read all skills up front (it wastes tokens). Each agent loads just the skill(s) it owns, when
its task type comes up:

| Load this skill      | …only when the task is                                            | Owner               |
| -------------------- | ----------------------------------------------------------------- | ------------------- |
| `project-context`    | session start / orienting / adopting an existing repo             | context-mapper      |
| `scaffolding`        | first-time project/app setup, new package                         | scaffold-agent      |
| `dev-tooling`        | setting up eslint/prettier/husky (setup, not per task)            | tooling-agent       |
| `docker-infra`       | Dockerfile / compose / local infra                                | docker-agent        |
| `documentation`      | README/ARCHITECTURE/CONTRIBUTING/ADR/changelog                    | docs-agent          |
| `db-schema`          | a model/migration/seed change                                     | db-agent            |
| `api-creation`       | an endpoint (route/controller/service)                            | api-generator-agent |
| `cron-jobs`          | a scheduled task / cron job                                       | api-generator-agent |
| `auth-patterns`      | auth, guards, sessions/JWT                                        | auth-agent          |
| `ui-integration`     | a page/component or client↔API wiring                             | ui-builder-agent    |
| `logging`            | logging setup, request middleware, structured logs                | logging-agent       |
| `monitoring`         | health checks, metrics endpoint, alerts, METRICS.md               | logging-agent       |
| `debugging`          | diagnosing errors, async propagation, error hierarchy             | logging-agent       |
| `testing`            | writing/extending hermetic tests (Tier 1)                         | test-agent          |
| `verification`       | proving the app RUNS (Tier 2: boot + ephemeral DB + real request) | test-agent          |
| `deployment`         | CI/env/release                                                    | deploy-agent        |
| `security-scan`      | pre-push security pass (or auth/input/deps changed)               | security-agent      |
| `ts-strict`          | any TS file — keep it in mind, don't re-read each time            | all code agents     |
| `post-change-review` | the gate (per-task: types+test; final: +lint/format/sonar)        | sonar-agent         |

**Secrets:** always generate `.env.example` (keys only); **never read or write a real
`.env`** (it's blocked by a hook in `settings.json`), and never print/commit secrets.

## Commands — WHAT triggers a workflow ([.claude/commands/](commands/))

The main loop is **`/spec` → `/plan` → `/tasks` → `/implement`**; `/run` is the direct
escape hatch.

| Command                                       | Does                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [`/spec <idea>`](commands/spec.md)            | Free-text idea → structured `specs/<feature>.md` (no code)                                                                   |
| [`/plan [slug?]`](commands/plan.md)           | Latest spec → atomic tasks in STATE.md (`pending`); shows the board, no execution                                            |
| [`/tasks [filter?]`](commands/tasks.md)       | Read-only view of the STATE.md board                                                                                         |
| [`/implement [id?]`](commands/implement.md)   | Get-shit-done: drive ALL ready tasks to done → final lint/format pass → report + suggest next. (Pass an id to run just one.) |
| [`/run agent:<name> …`](commands/run.md)      | Run one agent directly, bypassing the orchestrator (still gated)                                                             |
| [`/run skill:<name> …`](commands/run.md)      | Apply one skill in isolation to a file/context                                                                               |
| [`/debug <error/symptom>`](commands/debug.md) | Root-cause diagnosis: trace → write failing test → fix → gate                                                                |
| [`/hotfix <bug>`](commands/hotfix.md)         | Expedited fix on `fix/<slug>` branch — scoped (≤3 files), gated, asks before commit                                          |

## Quality gates (from `project.yaml`)

Run by sonar-agent (+ security-agent), stop at first failure. **Two tiers:**

- **Per task (fast, code-producing tasks only):** `npx tsc --noEmit` → `npm run test:coverage`.
  **Skipped** for `tooling-agent`, `docker-agent`, `docs-agent`, `deploy-agent` — these produce
  no TS source; see `quality.non_code_agents` in project.yaml. Non-code tasks get a manual
  review pass + existence check instead (saves 30–60 s per skipped gate).
- **Final, once at end of `/implement` (FE + BE):** `npm run lint -- --fix` → `npm run format`
  → `npx tsc --noEmit` → `npm run test:coverage` → `npm run sonar` (+ `npm audit`).

ESLint/Prettier run only in the final pass — not per task. Coverage floor: 80%. TS strict: on.

## Permissions — NEVER ask for tool approval during a build

All tool calls needed to build a project are pre-approved in `settings.json`:
`Read(**)', 'Write(**)', 'Edit(**)', and `Bash(**)` are allowed without prompting.
The only exceptions are `.env*` files — those are blocked by deny rules regardless.

**Only ask the user when:**

- The spec is genuinely ambiguous and a decision requires their input (ask once, then proceed).
- A destructive or irreversible action is about to happen (e.g. drop a production DB, force-push main).
- You hit an unexpected error that truly cannot be resolved from the code.

**Never ask for permission on:**

- Reading, writing, or editing any file (except `.env*` which is blocked by deny rules).
- Running `npm install`, `npm run *`, `npx prisma *`, `mkdir`, `git init`, `git add`, etc.
- Creating folders, writing config files, bootstrapping the project.

If you find yourself about to ask "can I run npm install?" — don't. Just run it.

## Agent runtime protocol — ALL specialist agents must follow every rule below

These rules keep the session context lean, make the monitor accurate, and prevent
a simple 8-task build from consuming 80%+ of the session.

### 1 · Self-log on startup (your FIRST Bash call — before any file read)

```bash
printf '%s AGENT <your-name>\n' "$(date '+%H:%M:%S')" \
  >> "${CLAUDE_PROJECT_DIR}/.agentic/events.log" 2>/dev/null || true
```

Replace `<your-name>` with your exact agent filename without `.md` (e.g. `db-agent`).

### 2 · Self-log each skill you load (immediately after reading the skill file)

```bash
printf '%s SKILL <skill-name>\n' "$(date '+%H:%M:%S')" \
  >> "${CLAUDE_PROJECT_DIR}/.agentic/events.log" 2>/dev/null || true
```

### 3 · Return a ONE-LINE verdict to the orchestrator — nothing more

```
DONE: T3 — Prisma Todo model + migration + seed. Gate: tsc ✓ cov 92%
BOUNCE: T4 → api-generator-agent — asyncHandler missing in controllers
```

**No code dumps. No file listings. No multi-paragraph summaries.**
The orchestrator only needs the verdict — code is already written to disk.
Every extra line you return costs the main session tokens it can never reclaim.

### 4 · Read minimal context — max 5 file reads before writing your first output

1. Read STATE.md for your task line only.
2. Use `get_minimal_context` / `get_impact_radius` (graph MCP) to scope files.
3. Fall back to PROJECT-MAP.md module graph only if graph is unavailable.
4. **Stop at 5 reads.** Never blanket-read a directory. Never read files outside
   your task's blast radius.

### 5 · Skip the per-task gate for non-code tasks

`tooling-agent`, `docker-agent`, `docs-agent`, `deploy-agent` produce no TS source.
Running `tsc --noEmit` on their output wastes 30–60s and context. Instead: confirm the
output files exist and are syntactically valid, then mark DONE. sonar-agent covers them
in the final gate.

### 6 · Dispatch independent tasks in parallel — never serial when deps allow

The orchestrator MUST issue all tasks whose dependencies are satisfied in a single
parallel batch. Never run T2, T3, T5 sequentially when they all depend only on T1
and T1 is done. A 10-task build with good parallelism takes 3–4 agent round-trips;
done serially it takes 10. Use a single `Agent` tool call with multiple invocations
for independent work.

## Tone & defaults

- Match the conventions in `project.yaml` (naming, paths, error shape, zod validation).
- Production-ready, not prototype: validated input, handled errors, tested behavior.
- When a task is ambiguous, the orchestrator asks **once**, then proceeds with a stated
  assumption rather than stalling.
- Keep STATE.md current — it's how the next session knows where things stand.
