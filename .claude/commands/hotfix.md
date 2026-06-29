---
description: Expedited fix flow — patch a critical bug, run the gate, and prepare for immediate deployment. Bypasses the full spec/plan cycle; still gated.
argument-hint: "<bug description or failing behavior — be specific about the impact>"
---

# /hotfix

For critical production bugs that can't wait for a `/spec → /plan → /implement` cycle.
Scoped, fast, gated — this is not a shortcut around quality, just around planning overhead.

The issue: **$ARGUMENTS** — what's broken, on which endpoint/component, and what the
expected behavior is. Be specific: "POST /api/todos returns 500 on empty title" beats
"todos are broken".

## Do this

1. **Engage [pm-agent](../agents/pm-agent.md)** as driver. Load [project.yaml](../../.agentic/project.yaml)
   and [STATE.md](../../STATE.md). **Check STATE.md first** — if there's an in-progress
   task that owns this file, coordinate before touching it.

2. **Create a hotfix branch immediately** (before any edit):
   ```bash
   bash "$CLAUDE_PROJECT_DIR/.claude/hooks/feature-branch.sh" fix <slug> <build-root>
   ```
   Branch will be named `fix/<slug>`. All edits land here — never directly on main.

3. **Scope the blast radius** — call `get_impact_radius` (code-review-graph MCP) for the
   affected file/module. Open only the affected set. Read no more than needed.

4. **Write a failing test first** ([debugging](../skills/debugging.md)):
   - Supertest for API bugs. Vitest for service/util bugs. Cypress for UI regressions.
   - The test must fail before the fix and pass after. This is the proof the bug is real
     and the fix is correct.

5. **Fix the root cause** — smallest change possible. A hotfix is not a refactor.
   Load [debugging](../skills/debugging.md) for error propagation patterns.
   Load [security-scan](../skills/security-scan.md) if the bug is auth/input-related.

6. **Per-task gate** (fast, required):
   ```bash
   npx tsc --noEmit             # affected code compiles
   npm run test:coverage        # new test passes; coverage holds ≥ 80%
   ```
   If the gate fails, fix the gate — never mark done on a red gate.

7. **Optional: full gate** (recommended for deploy):
   ```bash
   npm run lint -- --fix && npm run format
   npx tsc --noEmit
   npm run test:coverage
   npm audit
   ```

8. **Report and ASK** (pm-agent):
   - What was broken, what was fixed (root cause in one sentence).
   - Files changed (linked to lines).
   - The new failing→passing test.
   - Gate: PASS / FAIL.
   - Then ask: **commit + push + open PR?** or **deploy directly?** or **more context needed?**
   - Commit and push **only when the user confirms** — never automatic.

## Scope limits

A hotfix touches ≤ 3 files. If the fix requires more than that, it's not a hotfix — it
needs a `/spec → /plan → /implement` run. Say so.

## What hotfix is NOT for

- Feature additions (use `/spec`).
- Refactors, cleanup, dependency upgrades (use `/implement`).
- "The tests are slow" (use `/run agent:sonar-agent`).
- Database schema changes — those require a migration and the full gate.

## Conventional commit format

```
fix: <verb> <what broke> in <where>

Fixes: <symptom>
Root cause: <why it happened>
Test: <what the new test covers>
```

Example:
```
fix: guard against empty title in todo creation

Fixes: POST /api/todos returns 500 when title is empty string
Root cause: zod schema allowed min(0), error middleware exposed Prisma constraint
Test: Supertest: POST /api/todos with empty title → 422 VALIDATION_ERROR
```
