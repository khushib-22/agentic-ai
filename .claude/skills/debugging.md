---
name: debugging
domain: quality
description: Error tracing, async error propagation, stack trace patterns, Node.js debugger flags, structured error logging, and root-cause diagnosis strategies.
owner_agents: [logging-agent]
---

# Skill: Debugging

Systematic diagnosis of failures in the running app, test suite, or build. The goal is
always **root cause** — not workarounds, not log noise suppression.

## Principles

1. **Read the full stack trace** before anything else. The deepest frame is usually the cause.
2. **Reproduce in isolation.** A failing test that reliably reproduces beats a prod trace every time.
3. **One change at a time.** You can't diagnose if you change three things simultaneously.
4. **Add a test before fixing.** The bug is now a test case — the fix proves it.
5. **Async errors have their own propagation rules.** Unhandled promise rejections are silent
   killers — always wire `unhandledRejection` handlers.

---

## Node.js Debugger

### Attach in VS Code (launch.json)

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Attach to Node (server)",
      "type": "node",
      "request": "attach",
      "port": 9229,
      "restart": true
    }
  ]
}
```

Start server with inspector:
```bash
# Express server — debug mode
node --inspect=0.0.0.0:9229 -r tsx/esm server/server.ts

# Or via npm script (add to package.json)
"debug": "node --inspect=0.0.0.0:9229 -r tsx/esm server/server.ts"
```

### One-off breakpoint without VS Code

```ts
debugger; // Works when running with --inspect
```

---

## Async Error Propagation

### The silent unhandled rejection

```ts
// BAD — Promise failure is swallowed, app state is corrupted silently
router.get("/", async (req, res) => {
  const data = await service.getAll(); // if this throws, Express never sends a response
  res.json(data);
});

// GOOD — wrap in asyncHandler so Express error middleware catches it
import { asyncHandler } from "../utils/async-handler";
router.get("/", asyncHandler(async (req, res) => {
  const data = await service.getAll();
  res.json(data);
}));
```

```ts
// server/src/utils/async-handler.ts
import { Request, Response, NextFunction } from "express";
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
```

### Global safety net — `server/server.ts`

```ts
process.on("unhandledRejection", (reason) => {
  logger.error("unhandled_rejection", { reason: String(reason) });
  // Don't crash in dev; crash fast in production so the process manager restarts
  if (process.env.NODE_ENV === "production") process.exit(1);
});

process.on("uncaughtException", (err) => {
  logger.error("uncaught_exception", { message: err.message, stack: err.stack });
  process.exit(1); // always crash — state is unknown
});
```

---

## Error Classification

Use typed custom errors to distinguish operational (user-facing) from programmer errors:

```ts
// server/src/utils/app-error.ts
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly message: string,
    public readonly statusCode: number = 500,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
    Error.captureStackTrace(this, this.constructor);
  }
}

// Subtypes
export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super("NOT_FOUND", `${resource} '${id}' not found`, 404);
  }
}
export class ValidationError extends AppError {
  constructor(details: unknown) {
    super("VALIDATION_ERROR", "Invalid input", 422, details);
  }
}
export class UnauthorizedError extends AppError {
  constructor() {
    super("UNAUTHORIZED", "Authentication required", 401);
  }
}
```

Error middleware uses instanceof to decide response shape:

```ts
// server/src/middlewares/error-handler.ts
import { AppError } from "../utils/app-error";

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ code: err.code, message: err.message, details: err.details });
    return;
  }
  // Unexpected error — log the full stack, don't leak to client
  logger.error("unexpected_error", { message: err.message, stack: err.stack });
  res.status(500).json({ code: "INTERNAL_ERROR", message: "Something went wrong" });
}
```

---

## Diagnosing Test Failures

### Vitest — verbose + filter

```bash
# Run only the failing test, show full output
npx vitest run --reporter=verbose --testNamePattern="creates a todo"

# Run with coverage to see which branches aren't hit
npx vitest run --coverage
```

### Supertest — log request/response

```ts
// server/tests/todo.test.ts — add .set("Accept", "application/json") and check body
const res = await request(app).post("/api/todos").send({ title: "test" });
if (res.status !== 201) {
  console.error("Unexpected response:", JSON.stringify(res.body, null, 2));
}
expect(res.status).toBe(201);
```

### Prisma query debugging

```ts
// Enable Prisma query logging
const prisma = new PrismaClient({ log: ["query", "warn", "error"] });
```

---

## Common Root Causes Quick Reference

| Symptom | First thing to check |
|---------|---------------------|
| `Cannot read properties of undefined` | Null-check the chain; enable `exactOptionalPropertyTypes` |
| `ECONNREFUSED` | DB/Redis not running; check `.env` DATABASE_URL |
| `jwt malformed` | Token not sent / wrong header format (`Bearer <token>`) |
| Tests pass locally, fail in CI | Missing env var in CI; check `.env.example` vs CI secrets |
| `prisma generate` required | Ran `npm install` without running `prisma generate` after |
| Port already in use | Previous process not killed; `lsof -i :3000 \| awk 'NR>1{print $2}' \| xargs kill` |
| Tailwind classes not appearing | `content` glob in `tailwind.config.js` not matching the file |
| Type error after db-agent ran | Run `npx prisma generate` to regenerate the Prisma client types |

---

## Debug Command Usage

When Claude Code's `/debug` command fires, this skill guides:
1. Parse the error message / stack trace from `$ARGUMENTS`.
2. Identify the error type (AppError vs unhandled vs type error).
3. Locate the failing file/line using the stack trace.
4. Check the most likely root cause from the quick-reference table.
5. Write a failing test that reproduces the bug.
6. Fix the root cause (not the symptom).
7. Run the per-task gate (`tsc --noEmit` + `test:coverage`) to confirm the fix.

---

## `.env.example` additions

```
DEBUG_PRISMA=false              # set to true to enable Prisma query logging
NODE_OPTIONS=--inspect=0.0.0.0:9229   # uncomment for debugger attach in Docker
```
