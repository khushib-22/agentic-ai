---
description: Turn a free-text feature idea into a structured spec file at specs/<feature>.md — goal, constraints, API surface, DB changes, UI changes, and test cases. Writes the spec only, no code.
argument-hint: <feature description, e.g. "let users comment on posts">
---

# /spec

Turn a free-text feature idea into a structured, buildable spec **file**.

The idea: **$ARGUMENTS**

## Do this

1. **Engage [orchestrator-agent](../agents/orchestrator-agent.md).** Load
   [.agentic/project.yaml](../../.agentic/project.yaml) for stack + conventions.
2. **Derive a slug** for the feature (kebab-case, e.g. `post-comments`) and **write the
   spec to `specs/<slug>.md`** with exactly these sections:

   ```markdown
   # Spec: <Feature name>
   _status: draft · created: <today> · slug: <slug>_

   ## Goal
   One user-facing sentence — what the user can now do.

   ## Constraints
   - Non-functional limits: perf, security, roles, data volume, deadlines.
   - What's explicitly **out of scope**.

   ## API surface
   - METHOD /path — purpose; input shape; output shape; auth (public/user/role).

   ## DB changes
   - Model + fields/relations/indexes; new vs changed; migration notes.

   ## UI changes
   - Page/component; states handled (loading/error/empty/success); entry points.

   ## Test cases
   - Happy path(s), edge cases, and the auth denials (401 unauthenticated, 403 wrong role).

   ## Agents this will touch
   db-agent · api-generator-agent · auth-agent · ui-builder-agent · test-agent · deploy-agent
   (list only the relevant ones)
   ```
3. **Resolve ambiguity once** — ask the user with concrete options for any decision not
   inferable from project.yaml or existing code; otherwise state the assumption inline.

## Report

The path written (`specs/<slug>.md`) and a short summary. Hand off: run
[`/plan`](plan.md) to decompose it. **Do not write implementation code or tasks here.**
