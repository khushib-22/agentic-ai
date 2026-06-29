---
description: Display the current STATE.md task board — pending, in-progress, done, blocked. Read-only view, no side effects.
argument-hint: "[optional: filter by status or agent, e.g. pending | blocked | db-agent]"
---

# /tasks

Show the current task board. **Read-only — no side effects, no agents dispatched.**

Optional filter: **$ARGUMENTS** (a status `pending|in-progress|done|blocked`, or an agent name).

## Do this

1. Read [STATE.md](../../STATE.md).
2. Render the board grouped by status: 🟡 in-progress → 🔴 blocked → ⬜ pending → ✅ done.
   If `$ARGUMENTS` is given, show only matching rows.
3. For each task show: `id`, task, `agent`, `deps`, status, and (if blocked) the bounce
   finding.

## Report

A compact board plus a one-line summary: counts per status, what's ready to run next
(pending with deps satisfied), and anything blocked awaiting a fix. **Do not modify
STATE.md or run anything** — point to [`/implement`](implement.md) to execute.
