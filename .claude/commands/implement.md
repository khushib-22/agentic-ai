---
description: Get-shit-done mode — drive the WHOLE task board to completion: run every ready task in dependency order, gate each, do a final lint/format pass, then report and suggest what to do next.
argument-hint: "[optional: a task id to run just one task, e.g. T3]"
---

# /implement

Drive the board to done. By default this **completes all tasks in one run** (get-shit-done):
it keeps picking the next ready task until the board is green or genuinely stuck — you don't
re-invoke per task.

Optional: **$ARGUMENTS** — pass a task id (e.g. `T3`) to run just that one task instead.

## Do this

1. **Engage [pm-agent](../agents/pm-agent.md)** as the driver, with
   [orchestrator-agent](../agents/orchestrator-agent.md) decomposing/routing. Load
   [.agentic/project.yaml](../../.agentic/project.yaml) and [STATE.md](../../STATE.md).
   - **Put work on a feature branch first** — before any task, run
     `bash "$CLAUDE_PROJECT_DIR/.claude/hooks/feature-branch.sh" <feat|fix> <spec-slug> <build-root>`
     so changes land on `feat/<slug>` (or `fix/<slug>`), like normal dev. Branch creation is
     automatic; **commits and PRs are suggested + asked, never automatic** (see the end).
2. **Loop until done** (the get-shit-done core):
   ```
   while STATE.md has a pending task whose deps are all done:
       pick the next ready task (board order)
       flip it in-progress → dispatch its owning agent (loads only its skill)
       run the PER-TASK gate (fast): npx tsc --noEmit  +  npm run test:coverage  + security scan if relevant
       DONE → mark done   |   BOUNCE → re-dispatch once, then mark blocked + continue
   stop when: no ready tasks left (done), or only blocked tasks remain (stuck)
   ```
   Don't stop after one task. Keep STATE.md current the whole way.
   - If `$ARGUMENTS` names a task id, run only that task (with its gate) and skip the loop.
3. **Final pass — once, at the end** (not per task): run
   [tooling-agent](../agents/tooling-agent.md) / [sonar-agent](../agents/sonar-agent.md) to
   **lint + format the whole codebase** (`npm run lint -- --fix` then `npm run format`) for
   **both `client/` and `server/`**, then the full gate
   (`tsc → lint → format:check → test:coverage → sonar`) + [security-agent](../agents/security-agent.md).
   ESLint/Prettier run **here, once** — not on every task.
4. **Verify it RUNS** ([test-agent](../agents/test-agent.md) + [verification](../skills/verification.md)):
   spin an **ephemeral Postgres** (`.claude/hooks/ephemeral-db.sh`), `prisma migrate deploy`,
   **boot the app, hit `/api/health` + one real write→read**, tear down. This is Tier 2 — proof
   it runs, not just that mocked tests pass. **No Docker / no DB → suggest + ASK** the user to
   provide env and run `npm run verify` (mark verify DEFERRED, don't fake a pass).
5. **Report, then ASK what's next** (pm-agent) — don't just print suggestions; **ask the
   user a real question and wait** (see below). Include the verify verdict (VERIFIED/DEFERRED).

## Clarification during the run
If a task is genuinely ambiguous (a decision not inferable from the spec, project.yaml, or
existing code), **stop and ask the user** rather than guessing — then continue. Don't ask for
things you can reasonably infer.

## At the end — recommend AND ask (do both)

**1. Status + recommendation (suggest):**
```
✅ Build run complete — <N> done, <M> blocked · Goal: <goal> · Coverage: NN% · Gates: ✓/✗

On branch `feat/<slug>` — <K> files changed, uncommitted.

What's next? (recommended)
  • commit          — commit this work as `feat: <slug>` (Conventional Commits)
  • open a PR        — push the branch + open a PR (needs a remote/token)
  • /implement <Tx>  — finish blocked task (<reason>)
  • fix <issue>      — I noticed <issue>
  • test / run it    — run the suite, or start client + server locally
  • add <next feature> · /run agent:docs-agent — refresh docs
```
Tailor every line to what actually happened — real task ids, the real issue, the real next
milestone. No generic filler.

**2. Then ASK (interactive):** put those options to the user as a concrete multiple-choice
question (plus "something else / clarify"), and **wait** for their choice.
**Commits and PRs are SUGGESTED + ASKED — never automatic.** Only commit / push / open a PR
when the user picks it (then use a conventional commit message and the `feat/<slug>` branch).

## Report
Which tasks ran, files changed (point to them, don't dump), the final gate verdict, the
recommendation, and the question.
