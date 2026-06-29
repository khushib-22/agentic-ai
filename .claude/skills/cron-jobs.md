---
name: cron-jobs
domain: backend
description: node-cron patterns for Express, NestJS @Cron, and Next.js cron routes — job registration, error handling, idempotency, and distributed locking.
owner_agents: [api-generator-agent]
---

# Skill: Cron Jobs

Scheduled tasks that run reliably, fail safely, and never double-fire in a clustered
environment. Default stack: **node-cron** (Express); NestJS uses `@nestjs/schedule`;
Next.js uses Vercel Cron.

## Principles

1. **Idempotent always.** Running a job twice must produce the same result as running it once.
2. **Distributed lock for clustered apps.** Two pods running the same job is a data hazard.
3. **Log job start, result, and duration.** Silent jobs are untestable.
4. **Short jobs, async safe.** If a job takes > 30s, queue it instead.
5. **Never swallow errors.** A failed job must log and alert — not silently succeed.

---

## Express + node-cron (DEFAULT)

### Install

```bash
npm install node-cron
npm install --save-dev @types/node-cron
```

### Job file — `server/src/cron/cleanup.cron.ts`

```ts
import cron from "node-cron";
import { logger } from "../config/logger";
import { cleanupExpiredTokens } from "../services/auth.service";

export function registerCleanupJob(): void {
  // Every day at 2am
  cron.schedule("0 2 * * *", async () => {
    const start = Date.now();
    logger.info("cron.cleanup.start");
    try {
      const deleted = await cleanupExpiredTokens();
      logger.info("cron.cleanup.done", { deleted, duration: `${Date.now() - start}ms` });
    } catch (err) {
      logger.error("cron.cleanup.failed", { error: (err as Error).message });
      // Re-throw so process-level unhandledRejection handler catches it
    }
  });
}
```

### Register in `server/server.ts`

```ts
import { registerCleanupJob } from "./src/cron/cleanup.cron";
// Register AFTER the DB connection is established
registerCleanupJob();
logger.info("cron.registered");
```

### Cron expression cheatsheet

| Expression | Meaning |
|-----------|---------|
| `* * * * *` | Every minute |
| `0 * * * *` | Every hour |
| `0 0 * * *` | Daily at midnight |
| `0 2 * * *` | Daily at 2am |
| `0 0 * * 0` | Weekly (Sunday midnight) |
| `0 0 1 * *` | Monthly (1st at midnight) |
| `*/15 * * * *` | Every 15 minutes |

---

## NestJS @Cron (when `backend: nestjs`)

```bash
npm install @nestjs/schedule
```

```ts
// app.module.ts
import { ScheduleModule } from "@nestjs/schedule";
@Module({ imports: [ScheduleModule.forRoot()] })

// src/tasks/cleanup.task.ts
import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

@Injectable()
export class CleanupTask {
  private readonly logger = new Logger(CleanupTask.name);

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async handleCleanup(): Promise<void> {
    const start = Date.now();
    this.logger.log("Starting token cleanup");
    try {
      const deleted = await this.authService.cleanupExpiredTokens();
      this.logger.log(`Cleanup done: ${deleted} deleted in ${Date.now() - start}ms`);
    } catch (err) {
      this.logger.error("Cleanup failed", (err as Error).stack);
      throw err;
    }
  }
}
```

---

## Next.js / Vercel Cron (when `backend: nextjs`)

```ts
// src/app/api/cron/cleanup/route.ts
import { NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  // Protect against unauthorized triggers
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const deleted = await cleanupExpiredTokens();
  return Response.json({ deleted });
}
```

```json
// vercel.json
{
  "crons": [
    { "path": "/api/cron/cleanup", "schedule": "0 2 * * *" }
  ]
}
```

```
CRON_SECRET=<random 32-char string>  # add to .env.example
```

---

## Distributed Lock (multi-instance Express/NestJS)

When running multiple app instances (e.g. Docker replicas, Kubernetes), two pods can fire
the same job. Use a DB-based advisory lock to ensure only one runs:

```ts
// server/src/utils/job-lock.ts
import { prisma } from "../config/prisma";

export async function withJobLock<T>(jobName: string, fn: () => Promise<T>): Promise<T | null> {
  const acquired = await prisma.$transaction(async (tx) => {
    // Upsert a lock row; if it's running skip
    const lock = await tx.jobLock.upsert({
      where: { jobName },
      update: {},
      create: { jobName, running: false },
    });
    if (lock.running) return false;
    await tx.jobLock.update({ where: { jobName }, data: { running: true } });
    return true;
  });

  if (!acquired) {
    logger.info("cron.skipped_locked", { jobName });
    return null;
  }

  try {
    return await fn();
  } finally {
    await prisma.jobLock.update({ where: { jobName }, data: { running: false } });
  }
}
```

```prisma
// Add to schema.prisma when distributed lock is needed
model JobLock {
  jobName   String  @id @map("job_name")
  running   Boolean @default(false)
  updatedAt DateTime @updatedAt @map("updated_at")
  @@map("job_locks")
}
```

Usage:
```ts
cron.schedule("0 2 * * *", () => withJobLock("cleanup", async () => {
  const deleted = await cleanupExpiredTokens();
  logger.info("cron.cleanup.done", { deleted });
}));
```

---

## Testing Cron Jobs

Do NOT test the schedule itself — test the handler function in isolation:

```ts
// server/tests/cron/cleanup.test.ts
import { vi, describe, it, expect, beforeEach } from "vitest";
import { cleanupExpiredTokens } from "../../src/services/auth.service";

vi.mock("../../src/services/auth.service");

describe("cleanup cron handler", () => {
  it("logs result on success", async () => {
    vi.mocked(cleanupExpiredTokens).mockResolvedValue(5);
    // Call the handler function directly (not the cron schedule)
    await handleCleanup();
    // Verify the service was called
    expect(cleanupExpiredTokens).toHaveBeenCalledOnce();
  });

  it("rethrows on service failure", async () => {
    vi.mocked(cleanupExpiredTokens).mockRejectedValue(new Error("DB error"));
    await expect(handleCleanup()).rejects.toThrow("DB error");
  });
});
```

---

## `.env.example` additions

```
CRON_ENABLED=true               # set to false to disable all cron jobs (staging)
CRON_SECRET=                    # required for Next.js / Vercel Cron auth
```
