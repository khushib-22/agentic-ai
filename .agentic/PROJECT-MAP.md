# PROJECT-MAP — agentic-system
_stamp: 2026-06-23 · context-mapper · not a git repo at workspace root_

## What this is

A **spec-driven agentic build system** running inside Claude Code. It is the builder, not
an application. You write a spec or a slash command; the system decomposes it into tasks,
routes each task to the right specialist agent, executes the matching skill, and gates
every output before marking it done. Built apps land in named subfolders (`todo-app/`,
`notes-app/`, `auth-app/`). The control plane (`.claude/`, `.agentic/`, `STATE.md`,
`specs/`) always lives here, never under a build root.

## Stack (control plane only)

| Layer | Choice |
|---|---|
| Runtime | Claude Code (Claude Sonnet 4.6), Bash hooks |
| Context graph | code-review-graph (Tree-sitter, SQLite at `.code-review-graph/`) via MCP |
| Agent definitions | Markdown files under `.claude/agents/` |
| Skill definitions | Markdown files under `.claude/skills/` |
| Commands | Markdown files under `.claude/commands/` |
| Config | `.agentic/project.yaml` (single source of stack truth) |
| Secrets guard | `.claude/settings.json` (deny-read hook on `.env*`) |
| Task board | `STATE.md` (append-only, `pending → in-progress → done`) |
| Specs | `specs/<feature>.md` (structured intent, input to planner) |

## Generated-app default stack (what agents build by default unless spec overrides)

Backend: Node.js 20 ESM · Express · TypeScript strict · Prisma ORM · PostgreSQL
Frontend: React 18 · Vite · TypeScript strict · Tailwind CSS · React Router · Zustand
Testing: Vitest (unit + component) · Supertest (API integration) · Cypress (E2E)
Quality: ESLint · Prettier · Husky + commitlint · `npm audit`
Deploy: Vercel + GitHub Actions · Docker + docker-compose

Layout: **two independent apps**, each with its own `package.json` + `.env.example`.
No `shared/` package, no root workspace. REST API is the contract.

## Repo layout

```
agentic-system/                  ← workspace root (control plane lives here)
├── .agentic/
│   ├── project.yaml             ← manifest: stack defaults, paths, quality gates, logging/monitoring/cron
│   └── PROJECT-MAP.md           ← this file
├── .claude/
│   ├── CLAUDE.md                ← session entry point (16 agents, 19 skills, 7 commands)
│   ├── settings.json            ← hooks (SessionStart, PreToolUse, PostToolUse) + deny rules
│   ├── agents/                  ← 16 agent definitions (15 original + logging-agent)
│   ├── skills/                  ← 19 skill files (15 original + logging, monitoring, debugging, cron-jobs)
│   ├── commands/                ← 7 slash-command definitions (5 original + debug, hotfix)
│   └── hooks/                   ← bash hooks (project-context, block-env-read, bootstrap-project, …)
├── .code-review-graph/          ← Tree-sitter dependency graph (SQLite, MCP-served)
├── .mcp.json                    ← registers code-review-graph MCP server
├── specs/                       ← structured feature specs (one .md per feature)
├── STATE.md                     ← task board for current build run
├── WORKFLOW.md                  ← end-to-end workflow reference (9 phases + hotfix/debug flows)
├── AGENTS.md                    ← consolidated agent reference (16 agents, routing table)
├── SKILLS.md                    ← consolidated skill reference (19 skills, load-order table)
├── COMMANDS.md                  ← consolidated command reference + cheatsheet (7 commands)
├── POC-WALKTHROUGH.md           ← end-to-end demo: todo-app spec → plan → implement → verify
├── MONITORING.md                ← monitoring guide (health, metrics, alerting, METRICS.md)
├── METRICS.md                   ← build run log (appended by pm-agent after each /implement)
├── todo-app/                    ← BUILT APP: Todo CRUD (complete, 9/10 tasks done)
├── notes-app/                   ← BUILT APP: Notes CRUD (complete)
└── auth-app/                    ← BUILT APP: JWT auth system (complete)
```

## Module graph (control-plane flow)

```
User prompt
  │
  ├─ /spec  → specs/<feature>.md
  ├─ /plan  → STATE.md (pending tasks)
  └─ /implement (pm-agent drives)
       │
       └─ orchestrator-agent  ── reads STATE.md, routes by task type
            │
            ├─ scaffold-agent       → <build-root>/ shell, tsconfigs, entry files
            ├─ tooling-agent        → eslint/prettier/husky config
            ├─ db-agent             → schema.prisma, migrations, seeds
            ├─ api-generator-agent  → routes→controllers→services→repositories
            ├─ auth-agent           → JWT middleware, bcrypt, /api/auth/* routes
            ├─ ui-builder-agent     → pages, components, hooks, api client
            ├─ test-agent           → Vitest unit + Supertest integration + Cypress E2E
            ├─ docker-agent         → Dockerfile(.dev) + docker-compose
            ├─ deploy-agent         → GitHub Actions CI, Vercel config
            └─ docs-agent           → README, ARCHITECTURE, CONTRIBUTING
                 │
                 └─ sonar-agent (gate: tsc + test per task; lint+format+sonar+audit final)
                    security-agent  (gate: npm audit + OWASP scan; blocks on criticals)
```

## Agents (16) — `.claude/agents/`

| File | Category | Trigger | Skill(s) |
|---|---|---|---|
| `context-mapper.md` | infra | session start / adopt | project-context |
| `pm-agent.md` | infra | `/implement` | — |
| `orchestrator-agent.md` | infra | decompose/route | — |
| `scaffold-agent.md` | infra | scaffolding task | scaffolding, ts-strict |
| `tooling-agent.md` | infra | dev-tooling task | dev-tooling, ts-strict |
| `ui-builder-agent.md` | frontend | UI/component task | ui-integration, ts-strict |
| `api-generator-agent.md` | backend | endpoint task | api-creation, ts-strict |
| `db-agent.md` | backend | schema/migration task | db-schema, ts-strict |
| `auth-agent.md` | backend | auth task | auth-patterns, ts-strict |
| `docker-agent.md` | devops | Docker task | docker-infra |
| `deploy-agent.md` | devops | CI/release task | deployment |
| `test-agent.md` | quality | test task (Tier 1 + Tier 2) | testing, verification |
| `docs-agent.md` | quality | docs task | documentation |
| `sonar-agent.md` | quality | quality gate | post-change-review, ts-strict |
| `security-agent.md` | quality | security gate | security-scan, auth-patterns |
| `logging-agent.md` | quality | logging/monitoring/observability task | logging, monitoring, debugging |

## Skills (19) — `.claude/skills/`

Lazy-loaded. An agent reads its skill only when the matching task type fires.

`project-context` · `scaffolding` · `dev-tooling` · `docker-infra` · `documentation`
`db-schema` · `api-creation` · `cron-jobs` · `auth-patterns` · `ui-integration` · `testing`
`verification` · `deployment` · `security-scan` · `ts-strict` · `post-change-review`
`logging` · `monitoring` · `debugging`

## Commands (7) — `.claude/commands/`

| Command | Effect |
|---|---|
| `/spec <idea>` | Free-text → structured `specs/<feature>.md` |
| `/plan [slug]` | Latest spec → atomic tasks in `STATE.md` (pending) |
| `/tasks [filter]` | Read-only board view |
| `/implement [id]` | Drive all ready tasks to done; final gate pass; report |
| `/run agent:<name>` or `/run skill:<name>` | Bypass orchestrator; direct dispatch |
| `/debug <error>` | Root-cause diagnosis: trace → failing test → fix → gate |
| `/hotfix <bug>` | Expedited fix on `fix/<slug>` branch — scoped (≤3 files), gated |

## Hooks — `.claude/hooks/`

| Hook | Trigger | Does |
|---|---|---|
| `project-context.sh` | SessionStart | Emits context hint: map present / map missing / no config (adopt) |
| `block-env-read.sh` | PreToolUse (Read/Edit/Write/Bash) | Denies access to real `.env*` files |
| `bootstrap-project.sh` | Called by scaffold-agent last | git init, strip .gitkeep, lean `.claude/`, `.agentic/`, register + build code-review-graph |
| `feature-branch.sh` | (on-demand) | Creates a feature branch |
| `ephemeral-db.sh` | Called by test-agent Tier 2 | Spins up throwaway Postgres, runs migrate deploy + seed, tears down |

## Quality gates (two tiers)

**Per-task (fast, no lint/format):**
1. `npx tsc --noEmit` — touched code compiles
2. `npm run test:coverage` — coverage >= 80% in changed area

**Final (once at end of `/implement`):**
1. `npm run lint -- --fix` (ESLint, FE + BE)
2. `npm run format` (Prettier, FE + BE)
3. `npx tsc --noEmit` (whole project)
4. `npm run test:coverage` (>= 80% floor)
5. `npm run sonar` (SonarQube scan)
6. `npm audit` + secrets/OWASP scan (security-agent; criticals block)

## Built apps (current state)

### `todo-app/` — COMPLETE (9/10 done, T7 verify deferred)
**Model:** `Todo { id, title, completed, createdAt, updatedAt }` (table `todos`)
**API:** `GET/POST/PATCH/DELETE /api/todos` + `GET /api/health`
**Coverage:** server 99%, client 100%
**Has:** Dockerfile(.dev) + docker-compose, README, ARCHITECTURE, CONTRIBUTING
**Key files:**
- `server/server.ts` (listen) · `server/app.ts` (Express app, middleware, router mount)
- `server/src/routes/todo.routes.ts` → `controllers/todo.controller.ts` → `services/todo.service.ts` → `repositories/todo.repository.ts`
- `server/src/validations/todo.validation.ts` (zod)
- `client/src/pages/todo-page.tsx` · `components/todo-form/` · `components/todo-list/` · `components/todo-item/`
- `client/src/hooks/use-todos.ts` · `client/src/api/todo.service.ts`

### `notes-app/` — COMPLETE
**Model:** `Note { id, title, description, createdAt, updatedAt }` (table `notes`, index on `createdAt`)
**API:** CRUD `/api/notes` + `GET /api/health`
**Key files:**
- Server: `routes/note.routes.ts` → `controllers/note.controller.ts` → `services/note.service.ts` → `repositories/note.repository.ts`
- Client: components `note-card/`, `note-form/`, `note-list/` · hook `use-notes.ts` · api `notes.api.ts`
- `client/src/utils/format-date.ts`

### `auth-app/` — COMPLETE
**Model:** `User { id, email, passwordHash, createdAt, updatedAt }` (table `users`)
**API:** `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` (JWT-guarded) · `POST /api/auth/logout` · `GET /api/health`
**Auth strategy:** JWT access-only (stateless, 15m TTL), bcrypt password hashing (cost >= 10), client-side logout
**Key server files:**
- `src/routes/auth.routes.ts` → `controllers/auth.controller.ts` → `services/auth.service.ts` → `repositories/user.repository.ts`
- `src/middlewares/auth/require-auth.middleware.ts` (JWT guard)
- `src/utils/jwt.ts` · `src/utils/password.ts`
**Key client files:**
- `pages/login-page.tsx` · `pages/register-page.tsx` · `pages/dashboard-page.tsx`
- `store/auth-store.ts` (Zustand) · `routes/protected-route.tsx` · `api/auth.api.ts`
- `validations/auth.ts` (zod, client-side)

## Canonical path conventions (under any build root)

```
server/server.ts           ← HTTP bootstrap (listen only)
server/app.ts              ← Express app: middleware + router mount
server/src/routes/         ← Express routers, one per resource
server/src/controllers/    ← req/res handlers
server/src/services/       ← business logic
server/src/repositories/   ← Prisma data-access
server/src/middlewares/    ← auth, error, validate, rate-limit
server/src/validations/    ← zod request schemas
server/src/config/         ← env.ts, prisma.ts, logger.ts
server/src/utils/          ← app-error.ts, async-handler.ts, …
server/src/prisma/         ← schema.prisma, migrations/, seeders/
server/tests/              ← Supertest integration tests

client/src/main.tsx        ← React entry
client/src/App.tsx         ← Router provider + app root
client/src/api/            ← axios instance + per-resource service modules
client/src/pages/          ← route pages
client/src/components/     ← feature components (kebab-case folders)
client/src/routes/         ← react-router-dom config + guards
client/src/hooks/          ← custom hooks (use-*.ts)
client/src/store/          ← Zustand stores
client/src/validations/    ← client-owned zod form schemas
client/src/types/          ← client-owned DTO types
```

## Conventions

- **Imports:** `@/` alias, no deep relative paths
- **Files:** kebab-case (including component folders); components themselves PascalCase
- **Error shape:** `{ code: string; message: string; details?: unknown }`
- **Validation:** zod at every boundary; each app owns its schemas (no shared pkg)
- **Commits:** Conventional Commits (`feat:`, `fix:`, `chore:`, …)
- **Secrets:** `.env.example` only — real `.env` is hook-blocked and never committed
- **TS:** strict mode everywhere (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`)

## Where to change X

| Want to… | Go to |
|---|---|
| Change stack defaults | `.agentic/project.yaml` (stack section) |
| Add/edit an agent's behaviour | `.claude/agents/<agent>.md` |
| Change how a skill executes | `.claude/skills/<skill>.md` |
| Change quality gate rules | `.agentic/project.yaml` (per_task_gates / final_gates) |
| Add a spec for a new feature | Run `/spec <idea>` → `specs/<feature>.md` |
| Resume / inspect the task board | `STATE.md` |
| Add a new built app | Name it in the prompt ("build it in ./my-app") |
| Extend the todo-app backend | `todo-app/server/src/` (routes/controllers/services/repositories) |
| Extend the auth-app auth | `auth-app/server/src/middlewares/auth/` + `services/auth.service.ts` |
| Extend the notes-app UI | `notes-app/client/src/components/` + `hooks/use-notes.ts` |

## Graph availability

A `.code-review-graph/graph.db` is present at the workspace root. The MCP server is
registered in `.mcp.json` (`code-review-graph serve`). The repo is **not git-tracked** at
the workspace root, so incremental graph updates via the PostToolUse hook may be limited.
Each built app (`todo-app/`, `notes-app/`) is git-tracked and has its own graph at
`<app>/.code-review-graph/graph.db` with its own `.mcp.json`. Use `get_impact_radius` and
`get_minimal_context` MCP tools on those sub-repos for blast-radius analysis before edits.
