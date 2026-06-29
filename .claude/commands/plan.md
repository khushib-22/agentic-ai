---
description: Read the latest spec file, decompose it into atomic tasks, assign each to a specialist agent, and write them to STATE.md as pending. Shows the task board; does not execute.
argument-hint: "[optional: a spec slug/path to plan instead of the latest]"
---

# /plan

Decompose a spec into a routed, sequenced task board. **Planning only — no execution.**

Optional target: **$ARGUMENTS** (a spec slug or path; default: the most recent file in `specs/`).

## Do this

1. **Engage [orchestrator-agent](../agents/orchestrator-agent.md).** Load
   [.agentic/project.yaml](../../.agentic/project.yaml) and [STATE.md](../../STATE.md).
2. **Find the spec.** If `$ARGUMENTS` names one, use it; otherwise read the **latest**
   file in `specs/` (most recently modified). If `specs/` is empty, tell the user to run
   [`/spec`](spec.md) first and stop.
3. **Decompose** into the smallest single-agent (atomic) tasks. Assign each to its owner:
   - schema/migration → [db-agent](../agents/db-agent.md)
   - endpoints → [api-generator-agent](../agents/api-generator-agent.md)
   - auth/guards → [auth-agent](../agents/auth-agent.md)
   - pages/components → [ui-builder-agent](../agents/ui-builder-agent.md)
   - tests → [test-agent](../agents/test-agent.md)
   - ci/deploy → [deploy-agent](../agents/deploy-agent.md)
4. **Sequence** by dependency: schema → api → (auth ∥ ui) → tests → deploy.
5. **Write every task to STATE.md as `pending`** with `id`, `agent`, `deps`, `done-when`,
   and the source spec path.

## Report

**Show the task board** (the table you just wrote) and the dependency order, so the user
can review before running anything. **Do not dispatch agents or write code** — that's
[`/implement`](implement.md). Point the user there.
