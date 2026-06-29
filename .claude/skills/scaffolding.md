---
name: scaffolding
domain: infra
description: Project and app scaffolding — folder structure, monorepo layout, base config, entry files for frontend + backend. Use at project setup or when adding a new app/package.
owner_agents: [scaffold-agent]
---

# Skill: Scaffolding

The first phase of the lifecycle. Create a clean, conventional structure that every later
agent assumes — paths come from `project.yaml`. Build into `build.root` (the project root).

## Principles

1. **Create only what the prompt needs — NO empty folders, NO `.gitkeep`.** A folder is
   created when the first real file is written into it, not up front. An auth app does not
   get `cron/`, `sockets/`, `types/` just because the convention lists them. The layouts
   below are the **conventional home** for each concern, not a checklist to pre-create.
2. **Match `project.yaml`.** Stack, paths, naming all come from the manifest — never invent.
3. **Two INDEPENDENT apps:** `server/` and/or `client/` are **separately deployable** — each
   with its **own** `package.json`, `.env.example`, and types/validation. **No `shared/`
   folder, no root workspace `package.json`.** The REST API is the contract; each side owns
   its own zod/types (small, intentional duplication). A backend-only prompt gets `server/`
   alone. Mirrors the reference repos (`homecare-backend`, `oncomply-admin`).
4. **Self-contained + context-ready** (see "Make it self-contained" below).
5. **Idempotent.** Don't clobber existing files; create what's missing, leave the rest.

## Backend layout — `server/` (Express + TS, mirrors homecare-backend)

Layered: **routes → controllers → services → repositories → prisma.**

```
server/
├── server.ts                 # http bootstrap (listen)
├── app.ts                    # express app: middleware + mount routers
├── src/
│   ├── routes/               # one router per resource
│   ├── controllers/          # req/res handlers (group by domain, e.g. admin/)
│   ├── services/             # business logic
│   ├── repositories/         # prisma data-access layer
│   ├── middlewares/          # auth/, error, validate, rate-limit
│   ├── validations/          # zod request schemas
│   ├── config/               # env, db client, third-party clients
│   ├── constants/  utils/  cron/  sockets/   # cron + sockets optional
│   └── prisma/
│       ├── schema.prisma
│       ├── migrations/
│       └── seeders/
├── tests/                    # supertest integration
├── package.json · tsconfig.json · .env.example
```

## Frontend layout — `client/` (React + Vite + TS, mirrors oncomply-admin)

```
client/
├── index.html
├── src/
│   ├── main.tsx              # entry
│   ├── App.tsx               # router provider + shell
│   ├── api/                  # axios instance + per-resource service modules
│   ├── components/           # feature components (kebab-case folders)
│   ├── pages/                # route pages
│   ├── routes/               # react-router-dom config + guards
│   ├── hooks/                # use-*.ts
│   ├── context/  store/      # React context + zustand
│   ├── layout/  common/      # layout + shared small components
│   ├── validations/          # form schemas (zod)
│   ├── utils/  styles/  assets/  constants/
│   └── __tests__/  ·  cypress/e2e/
│   ├── types/                # client-owned API/DTO types (the REST contract)
│   └── __tests__/  ·  cypress/e2e/
├── package.json · tsconfig.json · vite.config.ts · .env.example
```

> ⚠️ The trees above are **reference homes, not a pre-create list.** Make the dirs you
> actually put files in for this feature; skip the rest. No empty dirs, no `.gitkeep`.

## Independent apps — NO `shared/`, NO root workspace

`client/` and `server/` are **separately deployable**. Do **not** create a `shared/` package
or a root workspace `package.json`. Each app is self-contained:

- **server/** owns its request validation in `server/src/validations` (zod) and its domain types.
- **client/** owns its form validation in `client/src/validations` (zod) and its API/DTO types
  in `client/src/types` — mirroring the REST response shape.
- The **REST API is the contract** between them. The small overlap (e.g. a `Note` shape,
  create/update field bounds) is **intentionally duplicated** — that's the price of independent
  deploys, and it's tiny. (Only build a shared package if a prompt explicitly asks.)

## Server `package.json` — canonical scripts

Use **exactly** this shape for every backend `server/package.json`. Script names are the
convention across all apps — agents and quality gates call these names, so changing them
breaks the pipeline.

```json
{
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon --exec tsx server.ts",
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write \"src/**/*.ts\"",
    "format:check": "prettier --check \"src/**/*.ts\"",
    "code:check": "npm run lint && npm run format:check",
    "code:fix": "npm run lint:fix && npm run format",
    "pre:commit": "lint-staged",
    "prisma:migrate": "npx prisma migrate dev --schema=src/prisma/schema.prisma",
    "prisma:generate": "npx prisma generate --schema=src/prisma/schema.prisma",
    "prisma:studio": "npx prisma studio --schema=src/prisma/schema.prisma",
    "prisma:seed:all": "node src/prisma/seeders/index.js",
    "prepare": "husky install"
  }
}
```

**Default is TypeScript** — format glob is `"src/**/*.ts"` and dev script is
`"nodemon --exec tsx server.ts"`. When the spec says JS, swap the glob to `"src/**/*.js"`
and the dev script to `"nodemon server.js"`. Script **names** never change — only the targets.

**NEVER use `ts-node`.** Always use `tsx` — it resolves `@/` path aliases automatically
from `tsconfig.json` with no extra packages. `ts-node` requires `tsconfig-paths` + `baseUrl`
and is fragile. Any agent that writes `ts-node` in a dev/exec script is wrong.

**Key conventions:**

- `code:check` = lint + format:check combined (used in CI gate instead of running both separately)
- `code:fix` = lint:fix + format combined (one command to fix everything locally)
- `pre:commit` calls `lint-staged` (wired by Husky `pre-commit` hook — see dev-tooling skill)
- `prepare` installs Husky automatically on `npm install`
- All Prisma scripts include `--schema=src/prisma/schema.prisma` — the schema lives at
  `server/src/prisma/schema.prisma` (relative path from the `server/` root)

## What to generate (minimal, real, need-based)

- A `package.json` **per app** (`server/package.json`, `client/package.json`) using the
  canonical scripts above for `server/`. **No root workspace package.json** — apps are independent.
- `tsconfig.json` per app per [ts-strict](ts-strict.md) (strict, `@/` paths).
- **A `.env.example` PER APP** (no values) — `server/.env.example` (e.g. `DATABASE_URL`,
  `PORT`, `CORS_ORIGIN`, `NODE_ENV`) and `client/.env.example` (e.g. `VITE_API_URL`). The
  real `.env` is never committed or read.
- `.gitignore` (incl. `.env*` and `.code-review-graph/`), the real entry files, and a
  `GET /api/health` route. **Nothing empty** — if a dir has no file yet, don't make it.

## Make it self-contained + context-ready — LEAN (don't clone the builder)

The generated project is the **product**; the agents/skills/commands are the **factory**.
Put only the product's own context + safety in it — **never copy the 15 agents / 14 skills /
5 commands**. They stay single-source (the workspace root, or a global `~/.claude` install).

**Don't do this by hand — run the deterministic bootstrap** (so it happens every time):

```bash
bash "$CLAUDE_PROJECT_DIR/.claude/hooks/bootstrap-project.sh" <build-root-abs> <name>
```

It performs, idempotently: `git init` · **delete every `.gitkeep` + prune empty dirs** ·
`.gitignore` essentials · lean `.claude/` (settings + the two `hooks/*.sh` + a short
project-specific `CLAUDE.md`) · ensure `.agentic/project.yaml` · register + build the
code-review-graph (`.mcp.json` + `.code-review-graph/`). It never clones agents/skills/
commands and never writes a real `.env`. Then [context-mapper](../agents/context-mapper.md)
writes `.agentic/PROJECT-MAP.md`.

**Hard rule:** never `mkdir` a folder you won't immediately put a file in, and **never create
`.gitkeep`**. The bootstrap also enforces this by pruning — but don't generate the cruft to
begin with.

## Hand off

Scaffolding sets the table for everyone else: [tooling](dev-tooling.md) adds lint/format/hooks,
[docker-infra](docker-infra.md) containerizes it, [documentation](documentation.md) writes the
README. Record in STATE.md that the `client/` + `server/` skeleton exists (independent apps,
no `shared/`) — later agents write into it.

## Checklist before done

- [ ] Only the folders this feature needs were created — **no empty dirs, no `.gitkeep`.**
- [ ] Scripts present for every quality gate; strict `tsconfig` + `@/` alias.
- [ ] `.gitignore` ignores `.env*` + `.code-review-graph/`; `.env.example` has all keys (no values); no real `.env`.
- [ ] **No `shared/` and no root workspace** — `client/`/`server/` independent; per-app `package.json` + `.env.example`.
- [ ] **Self-contained (lean):** `git init`; `.agentic/project.yaml`; lean `.claude/`
      (settings + hooks + short project CLAUDE.md) — **no agents/skills/commands copies.**
- [ ] context-mapper invoked → `.agentic/PROJECT-MAP.md` (+ graph) built; `.mcp.json` registered.
- [ ] Nothing existing clobbered; `npm install --prefer-offline` succeeds (uses local cache;
      falls back to network automatically if a package isn't cached yet).
