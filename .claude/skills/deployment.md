---
name: deployment
domain: devops
description: CI pipeline, env setup, health checks, and deploy commands for Vercel + GitHub Actions. Use when changing build/deploy config, env vars, or shipping a release.
owner_agents: [deploy-agent]
---

# Skill: Deployment

Target: Vercel. CI: GitHub Actions. Health check: `GET /api/health`. From `project.yaml`.

## Pipeline order (gates before deploy, always)

```
install → typecheck → lint → test → build → migrate deploy → deploy → health check
```

If any gate fails, the pipeline stops. Never deploy a red build.

## GitHub Actions

```yaml
# .github/workflows/ci.yml
name: ci
on: { push: { branches: [main] }, pull_request: {} }

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npx tsc --noEmit # typecheck gate
      - run: npm run lint # lint gate
      - run: npm run test:coverage # test gate (≥80%)
      - run: npm run build # build gate
```

Deploy runs on `main` only, after `verify` passes. Vercel's Git integration handles
preview deploys per-PR automatically; production promotes on merge to `main`.

## Environment variables

- Every env var is declared in `.env.example` (no values, just keys + a comment).
- Secrets live in Vercel project settings / GitHub Actions secrets — **never committed**.
- Validate env at boot so a missing var fails loud, not at first use:

```ts
// src/lib/env.ts
import { z } from "zod";
export const env = z
  .object({
    DATABASE_URL: z.string().url(),
    JWT_SECRET: z.string().min(32),
    NEXTAUTH_SECRET: z.string().min(32),
  })
  .parse(process.env);
```

## Migrations in CI

Run `npx prisma migrate deploy` (never `migrate dev`) as a deploy step, before the app
goes live, against the production `DATABASE_URL`. See [db-schema](db-schema.md). For a
destructive migration on a populated table, ship the backfill first, deploy in two steps.

## Health check

```ts
// src/app/api/health/route.ts
import { NextResponse } from "next/server";
import { db } from "@/server/db";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`; // DB reachable?
    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch {
    return NextResponse.json({ status: "degraded" }, { status: 503 });
  }
}
```

Vercel / uptime monitor polls this. 503 = pull from rotation / alert.

## Rollback

- Vercel: instant promote of the previous deployment ("Rollback" in the dashboard).
- DB: roll **forward** with a new migration — never delete an applied one. Keep
  migrations backward-compatible across one deploy so app + DB versions overlap safely.

## Checklist before done

- [ ] All gates run in CI in the right order; deploy gated on green.
- [ ] New env vars added to `.env.example` and to Vercel/Actions secrets.
- [ ] `migrate deploy` runs before app start; destructive changes have a backfill plan.
- [ ] `/api/health` reflects real dependency health.
- [ ] Rollback path verified (previous deploy promotable, migrations forward-compatible).
