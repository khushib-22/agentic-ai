---
name: dev-tooling
domain: infra
description: Developer tooling setup — ESLint, Prettier, Husky, lint-staged, commitlint, EditorConfig, and git strategy (branch naming, commit prefixes). Use during project setup or when standardizing a repo.
owner_agents: [tooling-agent]
---

# Skill: Developer Tooling

Phase 2 of the lifecycle. Set up the guardrails that keep every later commit consistent.
This is the **setup** of the quality tooling; [post-change-review](post-change-review.md)
is what **runs** it as a gate.

## What to configure

### ESLint + Prettier

- `eslint` with `@typescript-eslint` + the framework plugin (next/react). Ban `any`,
  unused vars, floating promises — align with [ts-strict](ts-strict.md).
- `prettier` for formatting; `eslint-config-prettier` so the two don't fight.
- Scripts: `"lint": "eslint . --max-warnings=0"`, `"format:check": "prettier --check ."`,
  `"format": "prettier --write ."`.

### Husky + lint-staged (pre-commit)

```jsonc
// package.json
"lint-staged": {
  "*.{ts,tsx}": ["eslint --fix --max-warnings=0", "prettier --write"],
  "*.{json,md,css}": ["prettier --write"]
}
```

```bash
npx husky init
echo "npx lint-staged" > .husky/pre-commit          # fast checks on staged files
echo "npx commitlint --edit \$1" > .husky/commit-msg
```

Pre-commit runs `lint-staged` (staged files only — fast). Pre-push (optional) can run the
full type/test gate. Don't put the whole slow suite in pre-commit — devs will `--no-verify`.

### commitlint (Conventional Commits)

- `@commitlint/config-conventional`. Enforce `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`,
  `test:`, `ci:`. This feeds automated changelogs + version bumps in [deployment](deployment.md).

### EditorConfig

- `.editorconfig`: UTF-8, LF, final newline, 2-space indent — consistent across editors.

## Git workflow (branch automatic; commits/PRs suggested + asked)

- **Branch per feature/fix — automatic.** `/implement` starts each feature on a branch via
  `.claude/hooks/feature-branch.sh <feat|fix> <slug> <root>` → `feat/<slug>` / `fix/<slug>`
  off `main`. Work always lands on a branch, never straight on `main`.
- **Commits — suggested + asked, NOT automatic.** At the end of a run, pm-agent recommends a
  Conventional commit (`feat: <slug>`) and **asks**; it only commits when the user says so.
  One logical change per commit.
- **PRs — suggested + asked.** Recommended at the end (needs a remote/token); opened only on
  the user's go-ahead. PR template from [documentation](documentation.md); merge requires green gates.

## Checklist before done

- [ ] ESLint + Prettier configured and not conflicting; `lint` / `format:check` scripts work.
- [ ] Husky installed; pre-commit runs lint-staged on staged files only.
- [ ] commit-msg hook enforces Conventional Commits.
- [ ] `.editorconfig` present.
- [ ] `npm run lint` and `npm run format:check` pass on the scaffolded code.
