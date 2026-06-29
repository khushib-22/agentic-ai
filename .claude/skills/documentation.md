---
name: documentation
domain: quality
description: Project documentation — README.md, ARCHITECTURE.md, CONTRIBUTING.md, ADRs, changelog. Use at setup and whenever a feature changes architecture or developer workflow.
owner_agents: [docs-agent]
---

# Skill: Documentation

Docs are part of "done", not an afterthought. Write the few documents that actually get
read, keep them short and current, and let them track real changes.

## The core set

### README.md (the front door)
- One-line what + why; quick start (`install → env → dev` in ≤5 commands); the command
  table; where the spec/board live. Skimmable in 60 seconds.

### ARCHITECTURE.md (the map)
- The stack (from `project.yaml`) and why. A diagram of the major pieces (FE ↔ API ↔ DB,
  auth flow). Folder layout and what lives where. Key decisions and trade-offs. Update it
  when a feature changes the shape of the system — not for every feature.

### CONTRIBUTING.md (the rules)
- How to run locally, the branch/commit conventions (from [dev-tooling](dev-tooling.md)),
  how to run the gates, the PR checklist. Keep it actionable.

### ADRs — `docs/adr/NNNN-title.md` (the why, over time)
- One short file per significant decision: **Context → Decision → Consequences**. Append
  only; supersede rather than edit. This is how the next engineer understands *why*, not just *what*.

### CHANGELOG.md
- Derived from Conventional Commits (`feat`/`fix` → entries). Updated at release by
  [deployment](deployment.md); docs-agent keeps the format.

## Templates worth shipping

- `.github/pull_request_template.md` — summary, linked task, screenshots, gate checklist.
- `.github/ISSUE_TEMPLATE/` — bug + feature stubs.

## Principles

1. **Short and current beats long and stale.** A wrong doc is worse than none.
2. **Generate from truth where possible** — commands from `package.json`, contracts from
   zod schemas, changelog from commits.
3. **Document decisions, not narration.** ADRs capture *why*; code shows *what*.

## Checklist before done

- [ ] README has quick start + command table and actually runs as written.
- [ ] ARCHITECTURE.md reflects the current stack + layout (updated if the feature changed it).
- [ ] CONTRIBUTING.md covers local run, conventions, gates, PR checklist.
- [ ] An ADR added for any significant/architectural decision in this change.
- [ ] PR template present.
