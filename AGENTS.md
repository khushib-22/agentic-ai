# Agents Reference

Complete roster of all agents in this agentic system. Each agent owns a **category** of
work, one or more **skills** (its execution playbook), and a clear **contract** (what it
takes in, what it puts out). The orchestrator reads this to route; specialists do the work.

> Agent definition files live in [.claude/agents/](.claude/agents/).
> Invoke any agent directly: `/run agent:<name> <instruction>`

---

## Infra Agents

### context-mapper
**Category:** infra · **Skill:** project-context  
**When to use:** Session start, adopting an existing repo, or when PROJECT-MAP.md is stale.  
**What it does:** Detects the real stack (never imposes defaults), writes `project.yaml`,
builds/refreshes `.agentic/PROJECT-MAP.md` and the code-review-graph. Makes the whole
project navigable for almost no tokens. Runs automatically — no user command.  
**Trigger:** Automatic on SessionStart hook; or manually when the project structure changes significantly.

---

### orchestrator-agent
**Category:** infra · **Skills:** (none — reads project.yaml + STATE.md)  
**When to use:** Any multi-agent, multi-step request. Entry point for `/spec`, `/plan`, `/implement`.  
**What it does:** Decomposes a spec into atomic single-agent tasks, sequences them by
dependency, routes each to the right specialist, gates outputs, and keeps STATE.md honest.
Writes **no feature code** — decomposes, routes, and verifies only.  
**Trigger:** `/spec`, `/plan`, `/implement`, or any request spanning more than one agent.

---

### pm-agent
**Category:** infra · **Skills:** (none — drives STATE.md to done)  
**When to use:** Driving the task board to completion (the "get-shit-done" driver).  
**What it does:** Owns the GOAL — picks the next ready task, dispatches its owning agent,
tracks progress, detects blockers, runs the final gate pass, and reports what's next.
Asks the user a real question at the end (commit? PR? next feature?). Does not write code.  
**Trigger:** Engaged by `/implement`.

---

### scaffold-agent
**Category:** infra · **Skills:** scaffolding, ts-strict  
**When to use:** First-time project/app setup; adding a new `client/` or `server/` package.  
**What it does:** Creates the folder structure, `package.json`, `tsconfig` (strict),
entry files (`server.ts`, `app.ts`, `main.tsx`, `App.tsx`), scripts, `@/` alias, and
`.env.example`. Calls `bootstrap-project.sh` last (git init, code-review-graph, lean `.claude/`).  
**Output:** Both apps install, typecheck, and run `npm run dev`/`build`.

---

### tooling-agent
**Category:** infra · **Skills:** dev-tooling, ts-strict  
**When to use:** Setting up ESLint + Prettier + Husky on a project (run once at setup).  
**What it does:** Installs and configures ESLint, Prettier, EditorConfig, Husky +
lint-staged (pre-commit on staged files), and commitlint (Conventional Commits). Sets up
`lint`, `format`, `format:check` scripts. Confirms `npm run lint` passes.  
**Output:** `npm run lint` and `npm run format:check` pass on the scaffolded code.

---

## Frontend Agents

### ui-builder-agent
**Category:** frontend · **Skills:** ui-integration, ts-strict  
**When to use:** Any React/Next.js page, component, form, or client↔API wiring task.  
**What it does:** Builds pages, feature components (kebab-case folders), custom hooks
(`use-*.ts`), Zustand stores, axios API client, and route config/guards. Wires client to
the backend REST API via `VITE_API_URL` / `NEXT_PUBLIC_API_URL`. Handles all four UI states:
loading, error, empty, success.  
**Stack options:** React + Vite (default) · Next.js (when prompt says so).  
**Output:** UI renders, all states handled, wired to API, `npm run build` passes.

---

## Backend Agents

### api-generator-agent
**Category:** backend · **Skills:** api-creation, ts-strict  
**When to use:** Adding or changing any API endpoint (route, controller, service, repo).  
**What it does:** Builds the full Express layered stack: `routes/ → controllers/ →
services/ → repositories/`. Validates all input with zod. Maps errors to `{ code, message, details? }`.
For NestJS: modules/controllers/services. For Next.js: `app/api/**/route.ts`.  
**Output:** Endpoint works; zod validates input; errors use standard shape; gate passes.

---

### db-agent
**Category:** backend · **Skills:** db-schema, ts-strict  
**When to use:** Any Prisma model change, migration, or seed.  
**What it does:** Defines/updates `schema.prisma`, runs `prisma migrate dev` (dev) or
`prisma migrate deploy` (CI/prod), writes seed scripts. Adds indexes for query performance.
Never runs `migrate dev` in CI — that's `migrate deploy`.  
**Output:** `prisma generate` succeeds; migration present; seed runs cleanly.

---

### auth-agent
**Category:** backend · **Skills:** auth-patterns, ts-strict  
**When to use:** Adding auth (JWT/session), protecting endpoints, RBAC role guards.  
**What it does:** Implements `POST /api/auth/register|login|logout|me`, bcrypt password
hashing (cost ≥ 10), JWT middleware (`requireAuth`), role guards. Stateless by default
(JWT access token, 15m TTL). Session-based if the prompt says so.  
**Output:** Auth routes work; protected endpoints return 401 unauthenticated, 403 wrong role.

---

### logging-agent _(new)_
**Category:** quality · **Skills:** logging, monitoring, debugging  
**When to use:** Setting up logging + observability on a new app; adding health/metrics to existing.  
**What it does:** Installs winston/pino logger, wires request-logger middleware (requestId
on every log line), updates error handler to include requestId, sets up `GET /api/health`
(DB ping), adds `GET /api/metrics` (prom-client) if metrics are enabled, and appends a
build run row to `METRICS.md` after each `/implement`.  
**Output:** `GET /api/health` returns `200 { status: "ok" }`; request logs appear in structured JSON.

---

## DevOps Agents

### docker-agent
**Category:** devops · **Skills:** docker-infra  
**When to use:** Containerizing the app; setting up local infra with Docker Compose.  
**What it does:** Multi-stage `Dockerfile` (prod, slim, non-root) + `Dockerfile.dev` (hot
reload), `.dockerignore`, `docker-compose.dev.yml` with Postgres + healthcheck + `depends_on`.
Verifies `docker compose up` boots the stack and health check passes.  
**Output:** `docker compose up` brings up app + DB with a healthy server.

---

### deploy-agent
**Category:** devops · **Skills:** deployment  
**When to use:** CI/CD config, environment setup, shipping a release to Vercel/preview/prod.  
**What it does:** GitHub Actions workflow (install → typecheck → lint → test → build →
`prisma migrate deploy` → deploy → health check), Vercel config, env secrets management,
rollback handle. Never ships a red build. Gates before deploy; confirms with user before
promoting to production.  
**Output:** Green CI pipeline; `/api/health` returns 200 post-deploy; rollback handle noted.

---

## Quality Agents

### test-agent
**Category:** quality · **Skills:** testing, verification  
**When to use:** Writing tests after any code task; running Tier-2 verification.  
**What it does:**
- **Tier 1 (hermetic):** Vitest unit tests for services/utils + Supertest API integration
  tests (mock DB or in-memory) + React component tests. Coverage ≥ 80%.
- **Tier 2 (verification):** Boots app against ephemeral Postgres (`ephemeral-db.sh`),
  runs `prisma migrate deploy`, hits `/api/health` + one real write→read. Tears down.  
**Output:** Tests pass; coverage ≥ 80% on touched area; Tier-2 either VERIFIED or DEFERRED.

---

### sonar-agent
**Category:** quality · **Skills:** post-change-review, ts-strict  
**When to use:** After every task (per-task gate) and once at the end of `/implement` (final gate).  
**What it does:**
- **Per task (fast):** `npx tsc --noEmit` + `npm run test:coverage`. No lint/format.
- **Final (once):** `lint --fix → format → tsc → test:coverage → sonar → npm audit`.  
**Gate result:** `DONE` (task marked done) or `BOUNCE` (re-dispatched to owning agent).

---

### security-agent
**Category:** quality · **Skills:** security-scan, auth-patterns  
**When to use:** Pre-push security pass; when auth/input/dependencies changed.  
**What it does:** `npm audit` (critical blocks), secrets detection (`.env` in commits),
OWASP checks (injection, XSS, IDOR, missing auth guards, CORS misconfiguration), headers
(helmet). Grades findings: critical = block; high = warn; medium/low = log.  
**Output:** PASS (deploy can proceed) or BLOCK (issue filed with specific finding + file).

---

### docs-agent
**Category:** quality · **Skills:** documentation  
**When to use:** Setup (initial docs) and when a change affects architecture or dev workflow.  
**What it does:** Writes/updates README (quick start + commands), ARCHITECTURE (stack +
diagram + layout + decisions), CONTRIBUTING (local run + conventions + gates + PR checklist),
ADRs for significant decisions, CHANGELOG (managed at release by deploy-agent).  
**Output:** README quick-start actually runs; architecture reflects current structure.

---

## Agent Routing Quick Reference

| Task type | Routed to |
|-----------|-----------|
| Project setup / new app | scaffold-agent |
| ESLint / Prettier / Husky | tooling-agent |
| Docker / local infra | docker-agent |
| Prisma model / migration / seed | db-agent |
| REST endpoint / tRPC router | api-generator-agent |
| Auth / JWT / role guard | auth-agent |
| React page / component / hook | ui-builder-agent |
| Logging / health / metrics | logging-agent |
| Unit / integration / E2E tests | test-agent |
| Boot verification (Tier 2) | test-agent |
| Quality gate | sonar-agent |
| Security scan | security-agent |
| Docs / ADR / changelog | docs-agent |
| CI / deploy / env | deploy-agent |
| Project context / adopt repo | context-mapper |
| Spec → tasks (decompose) | orchestrator-agent |
| Drive board to done | pm-agent |
