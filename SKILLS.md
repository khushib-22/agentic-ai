# Skills Reference

Skills are **execution knowledge** — reusable patterns loaded by agents only when needed.
An agent reads its skill(s) only when the matching task type fires (lazy-loaded, never
read all up front). Each skill targets a specific domain and a set of owner agents.

> Skill files live in [.claude/skills/](.claude/skills/).
> Apply directly: `/run skill:<name> <context>`

---

## Infra Skills

### project-context
**Owner:** context-mapper · **Domain:** infra  
**Trigger:** Session start; adopting an existing repo; PROJECT-MAP.md is stale.  
**What it covers:** How to detect the real stack (package.json/go.mod/requirements.txt),
write `project.yaml`, build/update the code-review-graph, and write `PROJECT-MAP.md`.
Covers the three entry cases: context exists, config present (no map), no config (adopt).  
**Key patterns:** Never impose defaults — detect what's there. Use `get_impact_radius` /
`get_minimal_context` before reading/editing files.

---

### scaffolding
**Owner:** scaffold-agent · **Domain:** infra  
**Trigger:** First-time project setup; creating a new `client/` or `server/` app.  
**What it covers:** Full folder structure for independent Express+TS `server/` and
React+Vite+TS `client/` apps. `package.json`, `tsconfig` (strict), entry files, scripts,
`@/` alias, `.env.example`. Bootstrap hook invocation (git init, graph, lean `.claude/`).  
**Key patterns:** No `shared/` package, no root workspace; REST is the contract. Two
independent, separately-deployable apps.

---

### dev-tooling
**Owner:** tooling-agent · **Domain:** infra  
**Trigger:** Setting up ESLint / Prettier / Husky (once at project setup, not per task).  
**What it covers:** ESLint (TypeScript rules, import order), Prettier (non-conflicting with
ESLint), lint-staged (staged-files only for speed), Husky hooks (pre-commit: lint-staged;
commit-msg: commitlint), EditorConfig, Conventional Commits config.  
**Key patterns:** Pre-commit fast (lint-staged only). Full typecheck/test is the gate's job.

---

### ts-strict
**Owner:** all code agents · **Domain:** infra  
**Trigger:** Any TypeScript file — keep in mind, don't re-read each time.  
**What it covers:** `strict: true`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`,
`noImplicitReturns`. Patterns for satisfying strict TS: explicit return types on exported
functions, typed errors, narrowing before access, `?.` vs `!` rules.  
**Key patterns:** No `as any`, no `!` for non-null, no implicit `any` return.

---

## Backend Skills

### api-creation
**Owner:** api-generator-agent · **Domain:** backend  
**Trigger:** Adding or changing any API endpoint.  
**What it covers:** Express router → controller → service → repository layered pattern.
NestJS module/controller/service. Next.js app/api route handler. tRPC routers.
Zod validation at the boundary, thin handlers, fat services, one error shape everywhere.  
**Key patterns:** `asyncHandler` wrapper; `validate()` middleware; `{ code, message, details? }` shape.

---

### auth-patterns
**Owner:** auth-agent, security-agent · **Domain:** backend  
**Trigger:** Auth setup, protecting endpoints, RBAC.  
**What it covers:** JWT strategy (access token, 15m TTL, HS256), bcrypt hashing (cost ≥ 10),
`requireAuth` middleware, role guards, `/api/auth/register|login|me|logout`. Session-based
alternative. Client-side auth store (Zustand + axios interceptor).  
**Key patterns:** Never store passwords in plain text. Never trust client-side auth state on
the server. Always return 401 (not 403) for missing auth.

---

### db-schema
**Owner:** db-agent · **Domain:** backend  
**Trigger:** Any Prisma model change, migration, or seed.  
**What it covers:** Prisma schema conventions (snake_case table names, `@@map`, soft delete
pattern, index strategy), migration workflow (`prisma migrate dev` for dev,
`prisma migrate deploy` for CI/prod), seed scripts, and N+1 query avoidance.  
**Key patterns:** `migrate dev` = dev only. `migrate deploy` = CI/prod. Never `db push` in prod.

---

### cron-jobs _(new)_
**Owner:** api-generator-agent · **Domain:** backend  
**Trigger:** Any scheduled task / cron job requirement.  
**What it covers:** node-cron (Express), `@Cron` + `@nestjs/schedule` (NestJS), Vercel Cron
routes (Next.js). Idempotency guarantees, distributed lock pattern (DB-based advisory lock),
job error handling, structured logging per job. Cron expression reference.  
**Key patterns:** Test the handler function directly — never test the cron schedule. Lock
before running in multi-instance environments.

---

### logging _(new)_
**Owner:** logging-agent, api-generator-agent · **Domain:** backend  
**Trigger:** Setting up logging on a new app; adding request context to error logs.  
**What it covers:** Winston setup (Express), nestjs-pino (NestJS), pino (Next.js).
Request-logger middleware (requestId, duration, status), structured JSON production format,
secrets masking, per-log-level guidance, file transports for production.  
**Key patterns:** `requestId` on every log line. `LOG_LEVEL=info` in prod. Mask before logging.

---

## Frontend Skills

### ui-integration
**Owner:** ui-builder-agent · **Domain:** frontend  
**Trigger:** Any React/Next.js page, component, form, or client↔API wiring task.  
**What it covers:** React + Vite SPA patterns (default), Next.js App Router patterns (when
prompted). Axios instance with baseURL + interceptors, per-resource service modules, Zustand
store, React Router guards, custom hooks (`use-*.ts`), loading/error/empty/success states,
Tailwind + MUI component patterns.  
**Key patterns:** `VITE_API_URL` env var; axios interceptor for auth header + 401 redirect;
protected route wrapper; `use-<resource>` hook abstracts all API state.

---

## DevOps Skills

### docker-infra
**Owner:** docker-agent · **Domain:** devops  
**Trigger:** Any Dockerfile / docker-compose / local infra task.  
**What it covers:** Multi-stage Dockerfile (builder → runtime, slim base, non-root user),
`Dockerfile.dev` (hot reload via bind mount), `.dockerignore` (excludes node_modules / .env
/ build), `docker-compose.dev.yml` (app + Postgres + healthcheck + `depends_on`), HEALTHCHECK
wired to `/api/health`.  
**Key patterns:** No secrets baked into images. Config via env. Non-root user in production.

---

### deployment
**Owner:** deploy-agent · **Domain:** devops  
**Trigger:** CI/CD config, env setup, releasing to Vercel/preview/prod.  
**What it covers:** GitHub Actions workflow (install → typecheck → lint → test → build →
`prisma migrate deploy` → deploy → health check), Vercel config (`vercel.json`), env
secrets in Actions/Vercel, rollback strategy, `prisma migrate deploy` (never `dev`) in CI.  
**Key patterns:** Never ship a red build. Confirm with user before promoting to production.

---

## Quality Skills

### testing
**Owner:** test-agent · **Domain:** quality  
**Trigger:** Writing or extending hermetic tests (Tier 1).  
**What it covers:** Vitest unit tests for services/utils (mock Prisma via `vitest.mock()`),
Supertest API integration tests (mount the Express app, no real DB), React component tests
(Testing Library + jsdom), Cypress E2E outline. Coverage ≥ 80% floor.  
**Key patterns:** Test behavior, not implementation. One `describe` per file. Mock at the boundary.

---

### verification
**Owner:** test-agent · **Domain:** quality  
**Trigger:** Tier-2: proving the app actually runs (boot + ephemeral DB + real request).  
**What it covers:** `ephemeral-db.sh` (spin up throwaway Postgres → migrate deploy → seed →
boot app → hit `/api/health` + one real write→read → tear down). If Docker/DB not available:
suggest + ask user, mark DEFERRED.  
**Key patterns:** This is proof of boot, not test coverage. One real HTTP round-trip is enough.

---

### post-change-review
**Owner:** sonar-agent · **Domain:** quality  
**Trigger:** After every task (per-task) and once at end of `/implement` (final).  
**What it covers:** Two-tier gate — per-task (fast: `tsc --noEmit` + `test:coverage`); final
(lint --fix → format → tsc → test → sonar → audit). Stop at first failure. DONE vs BOUNCE
decision logic.  
**Key patterns:** ESLint/Prettier run **only in the final gate** — never per task (too slow).

---

### security-scan
**Owner:** security-agent · **Domain:** quality  
**Trigger:** Pre-push security pass; when auth/input/dependencies changed.  
**What it covers:** `npm audit` (critical = block), secrets in commits (no `.env` committed,
no hardcoded tokens), OWASP top 10 (injection, XSS, IDOR, broken auth, missing headers),
helmet config check, CORS whitelist check.  
**Key patterns:** Critical findings block deploy. High = warn + file issue. Never `npm audit --ignore-scripts`.

---

### documentation
**Owner:** docs-agent · **Domain:** quality  
**Trigger:** Setup (initial docs) or when architecture/workflow changes.  
**What it covers:** README (quick start, commands, env vars), ARCHITECTURE (stack, diagram,
module layout, decisions), CONTRIBUTING (local run, conventions, gates, PR checklist), ADR
format, CHANGELOG (Conventional Commits, cut at release).  
**Key patterns:** Generate from truth where possible (commands from `package.json`, schemas
from Prisma). Verify the README quick-start actually runs.

---

## New Skills (added this session)

### monitoring _(new)_
**Owner:** logging-agent, deploy-agent · **Domain:** devops  
**Trigger:** Adding health checks, metrics endpoint, or observability to any app.  
**What it covers:** `GET /api/health` (DB ping, uptime), `GET /api/metrics` (prom-client
Prometheus format), HTTP request duration histogram, error rate counter, Prisma query timing,
Grafana alert rules, METRICS.md build run log, CI health-check polling.  
**Key patterns:** Health check MUST ping the DB — a 200 with a broken DB is a silent failure.

### debugging _(new)_
**Owner:** logging-agent · **Domain:** quality  
**Trigger:** Diagnosing a runtime error, test failure, or behavioral bug.  
**What it covers:** `asyncHandler` pattern, global `unhandledRejection`/`uncaughtException`
handlers, `AppError` typed hierarchy, error middleware classification, VS Code debugger
attach config, Vitest/Supertest debugging, common root-cause quick reference table.  
**Key patterns:** Write a failing test before fixing. Fix root cause, never suppress. One change at a time.

---

## Skill Load Order (by task type)

| Task type | Load these skills |
|-----------|------------------|
| Session start / adopt | project-context |
| New app scaffold | scaffolding + ts-strict |
| ESLint/Prettier setup | dev-tooling + ts-strict |
| Any TypeScript file | ts-strict (background) |
| DB model / migration | db-schema + ts-strict |
| REST/NestJS/Next.js endpoint | api-creation + ts-strict |
| Cron job | cron-jobs + ts-strict |
| Auth / guards | auth-patterns + ts-strict |
| React / Next.js UI | ui-integration + ts-strict |
| Logging setup | logging + monitoring |
| Error diagnosis | debugging + logging |
| Unit/integration tests | testing |
| Tier-2 verification | verification |
| Docker / compose | docker-infra |
| CI / deploy | deployment |
| Security review | security-scan (+ auth-patterns if auth touched) |
| Quality gate | post-change-review + ts-strict |
| Docs | documentation |
