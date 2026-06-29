# Commands Reference

Quick reference for every slash command in this agentic system. The main loop is
`/spec → /plan → /tasks → /implement`. Use `/run` to bypass the planner for one-off
work. Use `/debug` and `/hotfix` for emergency/diagnostic flows.

> Command files live in [.claude/commands/](.claude/commands/).

---

## Main Workflow

```
/spec <idea>
  └─ /plan [slug]
       └─ /tasks          (verify before running)
            └─ /implement [id]
```

---

## `/spec <idea>`

**File:** [.claude/commands/spec.md](.claude/commands/spec.md)

Turns a free-text feature idea into a structured, buildable spec file.

**Writes:** `specs/<slug>.md` with sections: Goal · Constraints · API surface · DB changes ·
UI changes · Test cases · Agents this will touch.

**Does NOT:** Write code, create tasks, or run agents.

**Output:** Path to the written spec. Prompts you to run `/plan` next.

**Examples:**
```
/spec let users comment on blog posts
/spec add JWT authentication with role-based access
/spec build a product catalog with image upload and search
/spec add email notification when a todo is overdue
```

**Tip:** Be as specific as you want — the more context, the sharper the spec. The spec agent
will ask once for any ambiguity not resolvable from `project.yaml`.

---

## `/plan [slug]`

**File:** [.claude/commands/plan.md](.claude/commands/plan.md)

Decomposes the latest spec (or a named spec) into a sequenced, routed task board.

**Reads:** The most recent file in `specs/` (or the slug you name).  
**Writes:** Tasks to `STATE.md` as `pending` — each with `id`, `agent`, `deps`, `done-when`.  
**Does NOT:** Dispatch agents or write code.

**Output:** The full task board table. Prompts you to run `/implement` next.

**Examples:**
```
/plan                        # plan the most recent spec
/plan post-comments          # plan specs/post-comments.md specifically
```

---

## `/tasks [filter]`

**File:** [.claude/commands/tasks.md](.claude/commands/tasks.md)

Read-only view of the current STATE.md task board.

**Displays:** Tasks grouped by status (🟡 in-progress → 🔴 blocked → ⬜ pending → ✅ done).  
**Does NOT:** Modify STATE.md or run anything.

**Optional filter:** Status (`pending | in-progress | done | blocked`) or agent name.

**Examples:**
```
/tasks                       # show everything
/tasks pending               # show only tasks not yet started
/tasks blocked               # show what's stuck and why
/tasks db-agent              # show only db-agent tasks
```

---

## `/implement [id]`

**File:** [.claude/commands/implement.md](.claude/commands/implement.md)

**Get-shit-done mode.** Drives the entire task board to completion in one run.

**Default behavior (no id):** Loops through all ready tasks in dependency order, gates
each one, then runs a final lint + format + sonar + audit pass at the end.

**With an id:** Runs only that one task (with its gate). Useful for resuming a partially-complete board.

**At the end:** Creates a feature branch, reports what ran, and **asks** (never auto-commits):
- commit as `feat:<slug>`?  
- push + open a PR?  
- run `/implement <Tx>` to fix a blocked task?

**Gate behavior:**
- **Per task (fast):** `tsc --noEmit` + `test:coverage` — no lint/format.
- **Final (once):** `lint --fix → format → tsc → test:coverage → sonar → npm audit`.
- Lint/Prettier run **only in the final pass**, never per task.

**Examples:**
```
/implement                   # run everything
/implement T4                # run only task T4
/implement T6                # resume a specific blocked or pending task
```

---

## `/run agent:<name> | skill:<name>`

**File:** [.claude/commands/run.md](.claude/commands/run.md)

Bypass the orchestrator. Run one agent or one skill directly. Same quality gate, no
spec/plan overhead.

### Agent dispatch

```
/run agent:<name> <instruction>
```

Resolves `<name>` against `.claude/agents/`, spawns that agent with `<instruction>`.
The quality gate still runs on the output.

**Examples:**
```
/run agent:api-generator-agent create POST /users route with email + password body
/run agent:db-agent add SoftDelete to the Post model with deletedAt timestamp
/run agent:ui-builder-agent add a search bar to the TodoPage that filters by title
/run agent:auth-agent protect GET /api/todos — require JWT, return user-scoped todos only
/run agent:test-agent write Supertest tests for all four /api/todos endpoints
/run agent:logging-agent set up structured logging and health check on the todo-app server
/run agent:docker-agent add Dockerfile.dev with hot reload for the server
/run agent:docs-agent update ARCHITECTURE.md to reflect the new cron jobs module
```

### Skill dispatch

```
/run skill:<name> <context>
```

Applies only that skill's knowledge to the context (a file, a snippet, or a description).

**Examples:**
```
/run skill:ts-strict check src/services/todo.service.ts
/run skill:security-scan review auth middleware for OWASP issues
/run skill:debugging trace why POST /api/todos returns 500 on empty title
/run skill:cron-jobs implement a daily cleanup job for expired sessions
```

---

## `/debug <error | symptom>`

**File:** [.claude/commands/debug.md](.claude/commands/debug.md)

Root-cause diagnosis. Traces errors, analyzes stack traces, writes a failing test, fixes
the root cause, and confirms the gate passes.

**Steps it takes:**
1. Parse and classify the error (runtime / test failure / behavioral / build).
2. Locate the source using the stack trace + code-review-graph.
3. Write a failing test that reproduces the bug.
4. Fix root cause (not symptom). Smallest change possible.
5. Run per-task gate. Report.

**Examples:**
```
/debug TypeError: Cannot read properties of undefined (reading 'id') at todo.service.ts:34
/debug POST /api/auth/login returns 500 when password is wrong instead of 401
/debug tests pass locally but fail in CI with ECONNREFUSED
/debug the TodoList component shows a blank screen after the second render
```

---

## `/hotfix <bug description>`

**File:** [.claude/commands/hotfix.md](.claude/commands/hotfix.md)

Expedited fix for critical production bugs. Scoped (≤ 3 files), fast, still gated.
Creates a `fix/<slug>` branch. No spec/plan cycle.

**Steps it takes:**
1. Creates `fix/<slug>` branch immediately.
2. Scopes blast radius via code-review-graph.
3. Writes a failing test first.
4. Fixes root cause (smallest change possible).
5. Runs per-task gate (+ full gate if deploy is imminent).
6. Reports and **asks** whether to commit + push + open PR.

**Examples:**
```
/hotfix POST /api/todos returns 500 on empty title — production is affected
/hotfix auth token is not invalidated on logout — security issue
/hotfix the delete button deletes the wrong todo item
```

**Scope limit:** ≤ 3 files. More than that → use `/spec → /plan → /implement`.

---

## Command Decision Tree

```
New feature / big change?
  └─ /spec → /plan → /implement

Inspect the current board?
  └─ /tasks [filter]

Run one specific task from the board?
  └─ /implement <task-id>

Targeted work on one agent/skill (no spec needed)?
  └─ /run agent:<name> <instruction>
     /run skill:<name> <context>

Production bug, need fix fast?
  └─ /hotfix <description>

Error to diagnose / test to write?
  └─ /debug <error or symptom>
```

---

## Cheatsheet

| Command | What it does | Modifies code? | Modifies STATE.md? |
|---------|-------------|---------------|-------------------|
| `/spec` | Idea → spec file | No | No |
| `/plan` | Spec → task board | No | Yes (pending) |
| `/tasks` | View board | No | No |
| `/implement` | Run all tasks to done | **Yes** | Yes (in-progress/done) |
| `/implement T3` | Run one task | **Yes** | Yes (that task) |
| `/run agent:X` | Dispatch one agent | **Yes** | No |
| `/run skill:X` | Apply one skill | **Yes (if code)** | No |
| `/debug` | Diagnose + fix bug | **Yes** | No |
| `/hotfix` | Expedited fix | **Yes** | No |
