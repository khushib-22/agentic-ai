---
name: post-change-review
domain: quality
description: Global quality gate — runs after every agent output before a task is marked done. Use automatically at the end of any code-producing task.
owner_agents: [sonar-agent]
trigger: after-every-agent-output
---

# Skill: Post-Change Review (Global Quality Gate)

This runs **after every agent finishes a code-producing task**, before the orchestrator
marks it `done` in [STATE.md](../../STATE.md). No output ships unreviewed. The
`sonar-agent` owns it (read-only); any agent may self-run it before handing back.

## Non-code task fast-path (check FIRST)

Before running any gates, check whether the task's agent is in `quality.non_code_agents`
in [project.yaml](../../.agentic/project.yaml):

```
non_code_agents: [tooling-agent, docker-agent, docs-agent, deploy-agent]
```

These agents produce **no TypeScript source** (config JSON/JS, Dockerfiles, Markdown, YAML).
Running `tsc --noEmit` and `test:coverage` against them wastes 30–60 s and always passes
vacuously. **Skip the per-task tsc+coverage gate entirely for these tasks.**

Instead, do a lightweight existence check:
- Verify the expected output artifacts exist (e.g., `.eslintrc.json`, `Dockerfile`,
  `README.md`, `.github/workflows/ci.yml`).
- If scaffold just ran, apply the structure gate (no `.gitkeep`, no empty dirs, `.git` +
  `PROJECT-MAP.md` present).

Then go straight to the manual review pass. Report as:
```
gates: skipped (non-code task — <agent-name>)
```

---

## Two gate tiers (from `project.yaml` → `per_task_gates` / `final_gates`)

Lint and format are **slow and noisy per task**, so they run **once at the end**, not after
every task. Stop at the first failure; bounce the task back to the owning agent.

**Per-task gate** — after each **code-producing** task (fast, catches breakage early):
```bash
npx tsc --noEmit          # typecheck the touched code — see ts-strict.md
npm run test:coverage     # the task's tests (≥ 80% per project.yaml)
```
A task is marked `done` when these pass (+ security scan if it touched auth/input/deps).
Tasks from `non_code_agents` skip this tier — see the fast-path above.

**Final gate** — once, at the end of `/implement`, across BOTH `client/` and `server/`:
```bash
npm run lint -- --fix     # ESLint — END ONLY, whole codebase, FE + BE
npm run format            # Prettier --write — END ONLY
npx tsc --noEmit          # full typecheck
npm run test:coverage     # full suite
npm run sonar             # Sonar scan — ingests the coverage report
```
ESLint/Prettier deliberately do **not** run per task — only in this final pass.

## Structure gate (enforces the scaffolding rules — runs in the FINAL pass)

Blocks if the project bootstrap didn't take. Run against the build root:
```bash
test -z "$(find <root> -name .gitkeep -not -path '*/node_modules/*')"        # no .gitkeep
test -z "$(find <root> -type d -empty -not -path '*/.git/*' -not -path '*/node_modules/*')"  # no empty dirs
test -d <root>/.git && test -f <root>/.agentic/PROJECT-MAP.md                # context present
```
Any failure → **BOUNCE to scaffold-agent** (re-run `bootstrap-project.sh <root>`). These are
the symptoms of a skipped bootstrap (`.gitkeep` cruft, empty convention dirs, no graph/map).

## Manual review pass (what the runners can't catch)

After the automated gates pass, review the diff against these:

**Correctness**
- [ ] Does it do what the spec/task actually asked? Re-read the task line in STATE.md.
- [ ] Edge cases handled: empty, null, boundary, concurrent, unhappy path.
- [ ] No off-by-one, no swallowed errors (`catch {}`), no unhandled promise.

**Context discipline** (existing projects — keeps token use down)
- [ ] The change stayed within the graph's reported blast-radius — no unrelated files touched.
- [ ] The agent scoped via `get_impact_radius`/`get_minimal_context` (or PROJECT-MAP), not a
      blanket tree read. If the diff sprawls beyond the impact set, ask why.

**Security** (delegate deeper checks to `/security-review`)
- [ ] All external input validated with zod at the boundary.
- [ ] Mutating/user-scoped endpoints are auth-guarded (see [auth-patterns](auth-patterns.md)).
- [ ] No secrets, tokens, or PII in code or logs.
- [ ] No SQL string-building; parameterized / ORM only.

**Contracts & consistency**
- [ ] Error shape is `{ code, message, details? }` everywhere.
- [ ] Follows `project.yaml` conventions (naming, paths, imports).
- [ ] Types flow end to end — no `any`, no casts to silence (see [ts-strict](ts-strict.md)).

**Tests**
- [ ] New code has tests incl. edge + unhappy + authz cases (see [testing](testing.md)).
- [ ] Tests assert behavior, not implementation.

**UI** (if applicable)
- [ ] Loading + error + empty + success states all present (see [ui-integration](ui-integration.md)).
- [ ] Accessible: semantic elements, labels, keyboard nav.

## Output format

Report back to the orchestrator as:

```
REVIEW: <task-id>
gates: typecheck ✓ | lint ✓ | format ✓ | test ✓ (cov 84%) | sonar ✓
manual: PASS  (or)  BLOCK
findings:
  - [blocker] <file:line> — <what + why>
  - [nit]     <file:line> — <suggestion>
verdict: DONE  |  BOUNCE → <agent> (<reason>)
```

- **Blocker** → bounce to the owning agent, do not mark done.
- **Nit** → note it; owning agent's call whether to fix now.
- Only `verdict: DONE` lets the orchestrator move the task to `done`.
