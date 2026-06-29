# specs/

Structured feature specs live here, one file per feature: `specs/<feature>.md`.

- **Written by** [`/spec`](../.claude/commands/spec.md) — turns a free-text idea into a
  structured spec (goal, constraints, API surface, DB changes, UI changes, test cases).
- **Read by** [`/plan`](../.claude/commands/plan.md) — picks up the **latest** spec file,
  decomposes it into tasks, and writes them to [STATE.md](../STATE.md) as `pending`.

Specs are the durable record of intent. Keep them; they're the input the planner and the
quality gate check work against.
