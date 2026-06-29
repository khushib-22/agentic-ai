# Proof-of-Concept Walkthrough
## End-to-End Spec-Driven Development Flow

This document demonstrates a complete spec-driven development flow using the agentic system —
from a free-text requirement through planning, implementation, verification, and deployment.
It uses the **`todo-app`** as the reference build (already complete) so every step is backed
by real code in this repo.

---

## The Goal

> **Requirement:** "Build a todo app. Users can create, complete, and delete todos. The UI
> should show loading/error/empty states. There should be a REST API, a React frontend, tests,
> Docker, and docs."

---

## Step 1 — Write the Spec (`/spec`)

```
/spec build a todo CRUD app with React frontend and Express backend
```

**What happens:** The orchestrator-agent reads `project.yaml` (stack defaults: Express + React +
Prisma + Postgres + Vite), resolves ambiguity (no special stack named → use defaults), and writes:

**Output:** `specs/todo-app.md`

```markdown
# Spec: Todo App
_status: draft · created: 2026-06-18 · slug: todo-app_

## Goal
A user can create, view, toggle complete, and delete todos via a React UI backed by a REST API.

## Constraints
- No auth (public app for now)
- Must handle all four UI states: loading, error, empty, success

## API surface
- GET /api/todos — list all; returns Todo[]
- POST /api/todos — create; body: { title: string }; returns Todo
- PATCH /api/todos/:id — update; body: { title?, completed? }; returns Todo
- DELETE /api/todos/:id — delete; returns 204
- GET /api/health — status check

## DB changes
- Model: Todo { id (uuid), title (string, min 1), completed (bool, default false),
  createdAt, updatedAt }; index on createdAt DESC

## UI changes
- TodoPage: full page, fetches all todos
- TodoForm: controlled input + submit
- TodoList: list of TodoItem; empty state
- TodoItem: title, complete toggle, delete button; loading state per item

## Test cases
- Happy path: CRUD round-trip
- Validation: POST with empty title → 422
- Not found: PATCH/DELETE non-existent id → 404
- UI: renders loading, error, empty, and populated states

## Agents this will touch
scaffold-agent · tooling-agent · db-agent · api-generator-agent · ui-builder-agent ·
test-agent · docker-agent · docs-agent · sonar-agent · security-agent
```

---

## Step 2 — Decompose into Tasks (`/plan`)

```
/plan
```

**What happens:** The orchestrator-agent reads `specs/todo-app.md` and sequences 10 atomic
tasks into STATE.md, each assigned to the right agent with dependencies declared.

**Output: STATE.md task board (pending)**

| id | task | agent | deps |
|----|------|-------|------|
| T1 | Scaffold independent `server/` + `client/` apps | scaffold-agent | — |
| T2 | Dev tooling: ESLint + Prettier + EditorConfig | tooling-agent | T1 |
| T3 | Prisma + Postgres: Todo model, migration, seed | db-agent | T1 |
| T4 | REST CRUD API for todos + error middleware + `/api/health` | api-generator-agent | T3 |
| T5 | React UI: TodoPage, TodoForm, TodoList, TodoItem, axios client | ui-builder-agent | T1 |
| T6 | Tier-1 tests: Vitest unit + Supertest API + component tests | test-agent | T4, T5 |
| T7 | Tier-2 verification: ephemeral Postgres boot + real CRUD | test-agent | T4 |
| T8 | Docker: Dockerfile(.dev) + docker-compose + healthcheck | docker-agent | T4, T5 |
| T9 | Docs: README, ARCHITECTURE, .env.example | docs-agent | T4, T5 |
| T10 | Final gate: lint + format + tsc + test + sonar + audit | sonar-agent + security-agent | T6 |

**Dependency order:**
```
T1 ─┬─ T2
    ├─ T3 ── T4 ─┬─ T6 ── T10
    │            ├─ T7
    │            ├─ T8
    │            └─ T9
    └─ T5 ───────┘
```

---

## Step 3 — Drive to Done (`/implement`)

```
/implement
```

**What happens:** pm-agent drives the board. orchestrator-agent picks the next ready task,
dispatches its owning agent (loading only its skill), runs the per-task gate, then continues.

### T1: scaffold-agent

Loads `scaffolding` + `ts-strict`. Creates:

```
todo-app/
├── server/
│   ├── package.json        (Node 20 ESM, express, tsx, vitest, supertest)
│   ├── tsconfig.json       (strict, exactOptionalPropertyTypes, noUncheckedIndexedAccess)
│   ├── server.ts           (listen on PORT; imports createApp)
│   ├── app.ts              (createApp: helmet+cors+json, mount /api, error handlers)
│   └── src/
│       ├── config/         (env.ts, logger.ts)
│       ├── middlewares/    (error-handler.ts)
│       ├── routes/         (index.ts + health.routes.ts)
│       └── utils/          (app-error.ts)
├── client/
│   ├── package.json        (React 18, Vite, TypeScript, Tailwind, axios)
│   ├── vite.config.ts      (@/ alias, react plugin)
│   ├── vitest.config.ts    (jsdom, testing-library)
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       └── styles/index.css
```

**Per-task gate:** `tsc --noEmit` (both apps) + `npm run test:coverage` → PASS.

---

### T2: tooling-agent (parallel with T3, T5)

Loads `dev-tooling`. Configures:
- ESLint (`@typescript-eslint`, `eslint-import-resolver-typescript`)
- Prettier (non-conflicting with ESLint)
- `.editorconfig`
- Husky (skipped — no git repo; commitlint optional)

**Per-task gate:** `npm run lint` + `npm run format:check` → PASS.

---

### T3: db-agent

Loads `db-schema`. Creates:

```prisma
// server/src/prisma/schema.prisma
model Todo {
  id          String   @id @default(uuid())
  title       String
  completed   Boolean  @default(false)
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@map("todos")
  @@index([createdAt(sort: Desc)])
}
```

Runs `npx prisma migrate dev --name init`. Writes seed:
```ts
// server/src/prisma/seeders/seed.ts — creates 3 sample todos
```

**Per-task gate:** `prisma generate` succeeds; `tsc --noEmit` → PASS.

---

### T4: api-generator-agent

Loads `api-creation` + `ts-strict`. Creates the full layered stack:

```
server/src/
├── routes/todo.routes.ts        GET/POST /api/todos, PATCH/DELETE /api/todos/:id
├── controllers/todo.controller.ts  asyncHandler wrappers; delegates to service
├── services/todo.service.ts     Business logic; calls repository
├── repositories/todo.repository.ts  Prisma data-access only
└── validations/todo.validation.ts   createTodoSchema, updateTodoSchema (zod)
```

Key decisions:
- `asyncHandler` wraps every route so async errors reach Express error middleware.
- Zod validation runs as `validate(schema)` middleware before the controller.
- Not-found throws `new NotFoundError("Todo", id)` → 404 `{ code: "NOT_FOUND", ... }`.
- `POST /api/todos` with `title: ""` → 422 `{ code: "VALIDATION_ERROR", details: [...] }`.

**Per-task gate:** `tsc --noEmit` + `npm run test:coverage` → PASS.

---

### T5: ui-builder-agent (parallel with T3)

Loads `ui-integration` + `ts-strict`. Creates:

```
client/src/
├── api/
│   ├── axios.ts             baseURL: VITE_API_URL, JSON headers
│   └── todo.service.ts      getAll, create, update, remove — typed
├── types/todo.types.ts      Todo interface, CreateTodoInput, UpdateTodoInput
├── hooks/use-todos.ts       useQuery/useMutation-like hook; loading/error/data state
├── pages/todo-page.tsx      Full page: uses useTodos, renders all four states
└── components/
    ├── todo-form/            Controlled input, submit button, clear on success
    ├── todo-list/            Maps todos to TodoItem; empty state
    └── todo-item/            Checkbox, title, delete button; per-item loading
```

**Per-task gate:** `tsc --noEmit` + component tests → PASS.

---

### T6: test-agent (Tier 1)

Loads `testing`. Writes hermetic tests with >80% coverage:

```
server/tests/
├── todo.test.ts     Supertest: GET/POST/PATCH/DELETE + validation + not-found
└── health.test.ts   GET /api/health → 200

client/src/
├── components/todo-form/todo-form.test.tsx
├── components/todo-list/todo-list.test.tsx
└── hooks/use-todos.test.ts
```

Coverage result: **server 99%, client 100%**.

**Per-task gate:** `tsc --noEmit` + `test:coverage` (≥ 80%) → PASS.

---

### T7: test-agent (Tier 2 verification)

Loads `verification`. Runs `ephemeral-db.sh`:

1. `docker run -d postgres:16` → wait for port 5432.
2. `prisma migrate deploy` against ephemeral DB.
3. `npm run seed` (optional).
4. Boot Express server.
5. `curl POST /api/todos { title: "test" }` → verify 201.
6. `curl GET /api/todos` → verify the todo appears.
7. Tear down container.

**Result:** VERIFIED (or DEFERRED if Docker unavailable — user asked to skip in the reference run).

---

### T8: docker-agent

Loads `docker-infra`. Creates:

```
todo-app/
├── server/
│   ├── Dockerfile            Multi-stage: builder (npm ci + build) → runtime (node:20-alpine, non-root)
│   └── Dockerfile.dev        tsx watch + bind mount for hot reload
├── client/
│   ├── Dockerfile            Multi-stage: builder (vite build) → nginx:alpine
│   └── Dockerfile.dev        vite dev server + bind mount
└── docker-compose.yml        postgres + server + client; HEALTHCHECK wired to /api/health
```

`docker compose up` → all services healthy.

---

### T9: docs-agent

Loads `documentation`. Writes:
- `todo-app/README.md` — quick start, API reference, env vars table.
- `todo-app/ARCHITECTURE.md` — stack diagram, layered backend, React data flow.
- `todo-app/CONTRIBUTING.md` — local setup, conventions, gate commands, PR checklist.
- `todo-app/server/.env.example` and `todo-app/client/.env.example`.

---

### T10: Final Gate (sonar-agent + security-agent)

```bash
# FE + BE, final pass
npm run lint -- --fix          # ESLint (--fix applies auto-fixable rules)
npm run format                 # Prettier --write
npx tsc --noEmit               # Full typecheck
npm run test:coverage          # ≥ 80% coverage floor
npm run sonar                  # SonarQube scan (SKIPPED — no scanner configured)
npm audit                      # Dependency scan (PASS — dev-only advisories)
```

**Result:** GREEN on all gates. sonar SKIPPED (no scanner). security PASS.

---

## Step 4 — Final Report (pm-agent)

```
✅ Build run complete — 9/10 done, T7 deferred (verify skipped at user request)
   Goal: Todo CRUD app · Coverage: server 99%, client 100% · Gates: ✓

On branch `feat/todo-app` — 47 files changed, uncommitted.

What's next?
  • commit          — commit as feat: add todo CRUD app
  • open a PR       — push + open a PR on GitHub
  • /implement T7   — run Tier-2 verification
  • /hotfix         — fix any issue found during local testing
  • add feature      — /spec add due dates and priority to todos
```

pm-agent **asks** (never auto-commits): "Which would you like to do?"

---

## What This Demonstrates

| Capability | Demonstrated by |
|-----------|----------------|
| Spec → structured plan | `/spec` → `specs/todo-app.md` |
| Plan → atomic tasks | `/plan` → STATE.md (10 tasks, sequenced) |
| Dependency ordering | T1→T3→T4, T1→T5, T4+T5→T6 |
| Agent specialization | 10 tasks → 8 different agents |
| Skill lazy-loading | Each agent loads only its 1-2 skills |
| Per-task fast gate | `tsc + test` after each task |
| Final comprehensive gate | lint+format+tsc+test+sonar+audit at end |
| Tier-2 boot verification | Ephemeral Postgres + real HTTP round-trip |
| BOUNCE/retry | Gate failure → re-dispatches to owning agent |
| USER in the loop | pm-agent asks before commit/push/PR |
| Multi-framework support | Express (server) + React/Vite (client) — each independent |

---

## Running It Yourself

```bash
# Clone and enter the workspace
cd /home/sg/khushi/OKR-Q2-2026/agentic-system

# Try the full flow for a new feature
/spec add due dates and priority levels to todos

# Review the spec
cat specs/due-dates-priority.md

# Decompose into tasks
/plan

# Run everything
/implement
```

Or jump to the existing todo-app:

```bash
# Backend
cd todo-app/server
cp .env.example .env           # fill in DATABASE_URL
npm install
npx prisma migrate deploy
npm run seed
npm run dev                    # http://localhost:3000

# Frontend (new terminal)
cd todo-app/client
cp .env.example .env           # VITE_API_URL=http://localhost:3000
npm install
npm run dev                    # http://localhost:5173

# Or with Docker
cd todo-app
docker compose up
```

---

## Reference: Built Apps in This Repo

| App | Spec | Backend | Frontend | Status |
|-----|------|---------|----------|--------|
| `todo-app/` | `specs/todo-app.md` | Express + Prisma + Postgres | React + Vite + Tailwind | ✅ 9/10 done |
| `notes-app/` | `specs/notes-app.md` | Express + Prisma + Postgres | React + Vite + Tailwind | ✅ Complete |
| `auth-app/` | `specs/auth-system.md` | Express + JWT + bcrypt | React + Zustand | ✅ Complete |

Each is a full vertical slice: DB model → API → React UI → tests → Docker → docs.
