# End-to-End Workflow

How agents and skills connect across the lifecycle — from entering a project through to
release, for **frontend and backend**. [pm-agent](.claude/agents/pm-agent.md) drives to done;
[orchestrator-agent](.claude/agents/orchestrator-agent.md) decomposes/routes; each task is
gated before it's `done`.

```
  ENTER ANY PROJECT
  └─ context-mapper (project-context)  ── auto, no command
     ├─ existing repo, no .claude/ → ADOPT: detect real stack → write project.yaml
     ├─ build/refresh code-review-graph (MCP) + .agentic/PROJECT-MAP.md
     └─ agents read the graph/map BEFORE the tree (≈82× fewer tokens)

  /spec → /plan → /implement   (pm-agent: get-shit-done — drain the board in parallel batches)

  Orchestrator dispatches all ready tasks (no file conflicts) as one Agent-call batch.
  Wall-clock time = slowest task per batch, not the sum of all tasks.

  [alone]    1. Project Setup          scaffold-agent
  [parallel] 2. Tooling ∥ Infra ∥ Docs tooling-agent ∥ docker-agent ∥ docs-agent
  [parallel] 4. Logging & Observability logging-agent (can overlap with tooling/infra/docs)
  [serial]   5. Schema                  db-agent  (must land before api)
  [serial]   6. API                     api-generator-agent
  [parallel] 5b/6b. Auth ∥ UI           auth-agent ∥ ui-builder-agent  (server vs client)
  [parallel] 7. Tests ∥ Deploy          test-agent ∥ deploy-agent
  [parallel] 8. Pre-Push Review         sonar-agent ∥ security-agent
```

### Hotfix Workflow (bypass planning for critical bugs)

```
  /hotfix <bug>
    ├─ feature-branch.sh  →  fix/<slug> branch
    ├─ logging-agent: find requestId in error logs → trace to file/line
    ├─ test-agent: write failing test (proves bug exists)
    ├─ per-task gate: tsc --noEmit + test:coverage
    └─ pm-agent: report + ASK (commit? push? PR?) — never automatic
```

### Debug Workflow

```
  /debug <error or symptom>
    ├─ classify: runtime | test failure | behavioral | build error
    ├─ locate source via stack trace + code-review-graph get_impact_radius
    ├─ write failing test (Supertest or Vitest)
    ├─ fix root cause (debugging skill: asyncHandler / AppError / nullcheck)
    └─ gate: tsc --noEmit + test:coverage → report
```

## Gates (two tiers)

- **Per task (fast):** `npx tsc --noEmit` + `npm run test:coverage` (+ security scan if it
  touched auth/input/deps).
- **Final, once at the end of `/implement` (FE + BE):** `npm run lint -- --fix` → `npm run
  format` → full typecheck/test → `npm run sonar` (+ `npm audit`). ESLint/Prettier run **only
  here**, never per task.

## The 8 phases (FE + BE)

| # | Phase | Owns it | Frontend | Backend |
|---|-------|---------|----------|---------|
| 1 | **Project Setup** | scaffold-agent | `client/` shell, components dir | `server/` layered dirs, prisma |
| 2 | **Developer Tooling** | tooling-agent | eslint/prettier/husky (shared) | shared config |
| 3 | **Infra & Docs** | docker-agent, docs-agent | web container | api container + Postgres; README/ARCH |
| 4 | **Logging & Observability** | logging-agent | — | request logger middleware, `/api/health`, `/api/metrics`, error handler, METRICS.md |
| 5 | **Architecture** | ui-builder / db + auth | routes, state (zustand), layout | models, migrations, auth |
| 6 | **Feature Development** | ui-builder / api-generator | components, forms, api client | routes → controllers → services → repos |
| 7 | **Testing & QA** | test-agent | component + E2E (hermetic) | unit + API integration + authz (hermetic) |
| 7b | **Verify it runs** | test-agent | `npm run build` | boot + ephemeral Postgres + `/api/health` + 1 real CRUD; else suggest+ask |
| 8 | **Pre-Push Review** | sonar + security | lint/types + XSS/headers | lint/types + injection/authz/secrets |
| 9 | **Merge & Release** | deploy-agent (+ docs) | build + deploy web | migrate + deploy api; changelog |

## Full roster (15 agents)

**Infra:** context-mapper · orchestrator-agent · pm-agent · scaffold-agent · tooling-agent
**Frontend:** ui-builder-agent
**Backend:** api-generator-agent · db-agent · auth-agent
**DevOps:** docker-agent · deploy-agent
**Quality:** test-agent · sonar-agent · security-agent · docs-agent · logging-agent

See [.claude/CLAUDE.md](.claude/CLAUDE.md) for the routing table and [.claude/skills/](.claude/skills/)
for the HOW behind each phase.
