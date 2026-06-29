---
description: Run a specific agent or a single skill directly, bypassing the orchestrator. Usage: /run agent:<name> <instruction>  OR  /run skill:<name> <context>. Same quality gates, no spec/plan overhead.
argument-hint: "agent:<name> <instruction>  |  skill:<name> <context>"
---

# /run

Target one agent or one skill directly — no spec, no plan, no STATE.md task. For when you
just want to regenerate a route, fix a test, or apply one skill to one file.

The request: **$ARGUMENTS**

## Dispatch by prefix

Parse the first token of `$ARGUMENTS`:

### `agent:<name> <instruction>`
1. Resolve `<name>` against [.claude/agents/](../agents/) (e.g. `api-generator-agent`,
   `db-agent`, `ui-builder-agent`, `auth-agent`, `test-agent`, `deploy-agent`). If it
   doesn't match a file, list the valid agents and stop.
2. Spawn that agent via the `Agent` tool with `<instruction>` as the task. It loads its own
   declared skills and follows its input/output contract.
3. **Run the gate anyway:** [sonar-agent](../agents/sonar-agent.md) runs
   [post-change-review](../skills/post-change-review.md) on the output. Same quality bar as
   the orchestrated flow — direct run skips the spec, not the gate.
   _Example:_ `/run agent:api-generator-agent create POST /users route with email + password`

### `skill:<name> <context>`
1. Resolve `<name>` against [.claude/skills/](../skills/) (e.g. `ts-strict`, `testing`,
   `db-schema`). If it doesn't match, list the valid skills and stop.
2. Apply **only that skill's** knowledge to `<context>` (a file path, a snippet, or a
   description) — analyze or generate per the skill, no broader agent behavior.
3. If the skill produced code changes, run the gate on them; a pure-analysis skill (e.g.
   `ts-strict` checking a file) just reports findings.
   _Example:_ `/run skill:ts-strict check src/api/users.ts`

## Guardrails

- Direct run **bypasses the orchestrator and writes no STATE.md task** — it's for
  one-off, targeted work. For a whole feature, use [`/spec`](spec.md) → [`/plan`](plan.md)
  → [`/implement`](implement.md).
- If the instruction clearly spans multiple agents, say so and recommend the planned flow.

## Report

What ran (agent or skill + name), files changed or findings, and the gate verdict.
