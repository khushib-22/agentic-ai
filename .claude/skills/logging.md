---
name: logging
domain: backend
description: Structured logging setup with Winston, request/response middleware, log levels, log rotation, and framework-specific patterns for Express, NestJS, and Next.js.
owner_agents: [logging-agent, api-generator-agent]
---

# Skill: Logging

Structured, levelled logging across the full stack — from HTTP requests to business events
to error traces. Default stack uses **winston** (Express/NestJS); Next.js uses its built-in
`pino` or the `winston` wrapper depending on what the prompt says.

## Principles

1. **Never log secrets.** Mask passwords, tokens, API keys before they reach any log sink.
2. **Structured over free-text.** Every log line is JSON in production; human-readable in dev.
3. **Context on every line.** Include `requestId`, `userId` (when known), `method`, `path`,
   `statusCode`, `duration` — never orphan a log with no trace ID.
4. **Log at the right level.** `error` = app broken, `warn` = degraded/unexpected recoverable,
   `info` = key lifecycle events, `debug` = diagnostic (off in production).
5. **No noise in prod.** Default prod level: `info`. Never ship `debug` to production logs.

---

## Express + Winston (DEFAULT)

### 1. Logger setup — `server/src/config/logger.ts`

```ts
import winston from "winston";

const { combine, timestamp, json, colorize, simple } = winston.format;

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
  format: combine(
    timestamp({ format: "ISO" }),
    process.env.NODE_ENV === "production" ? json() : combine(colorize(), simple()),
  ),
  transports: [
    new winston.transports.Console(),
    // File transport — production only
    ...(process.env.NODE_ENV === "production"
      ? [
          new winston.transports.File({ filename: "logs/error.log", level: "error" }),
          new winston.transports.File({ filename: "logs/combined.log" }),
        ]
      : []),
  ],
});
```

### 2. Request logging middleware — `server/src/middlewares/request-logger.ts`

```ts
import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import { logger } from "../config/logger";

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = randomUUID();
  const start = Date.now();

  // Attach requestId so downstream code can read it
  res.locals["requestId"] = requestId;
  req.headers["x-request-id"] = requestId;

  res.on("finish", () => {
    logger.info("http", {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${Date.now() - start}ms`,
      userAgent: req.headers["user-agent"],
    });
  });

  next();
}
```

### 3. Mount in `server/app.ts` (BEFORE routes)

```ts
import { requestLogger } from "./src/middlewares/request-logger";
app.use(requestLogger);
```

### 4. Business event logging in services

```ts
import { logger } from "../config/logger";

// Good: named event + structured context
logger.info("user.registered", { userId: user.id, email: user.email });
logger.warn("rate_limit.approaching", { userId, requestCount });
logger.error("payment.failed", { orderId, error: err.message, stack: err.stack });

// Bad: free-text, no context
logger.info(`User ${email} registered`);
```

### 5. Error middleware — include requestId in error log

```ts
// server/src/middlewares/error-handler.ts
import { logger } from "../config/logger";

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  const requestId = res.locals["requestId"] as string;
  logger.error("unhandled_error", {
    requestId,
    message: err.message,
    stack: process.env.NODE_ENV !== "production" ? err.stack : undefined,
  });
  res.status(500).json({ code: "INTERNAL_ERROR", message: "Something went wrong" });
}
```

---

## NestJS (when `backend: nestjs`)

Use NestJS built-in `Logger` or swap to `nestjs-pino` / `winston-nestjs` for structured output.

```ts
// src/common/logger/logger.module.ts
import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === "production" ? "info" : "debug",
        transport: process.env.NODE_ENV !== "production" ? { target: "pino-pretty" } : undefined,
        autoLogging: true,
        serializers: {
          req: (req) => ({ method: req.method, url: req.url, id: req.id }),
        },
      },
    }),
  ],
})
export class AppLoggerModule {}
```

Inject via constructor:
```ts
import { Logger } from "@nestjs/common";
@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);
  createUser(...) { this.logger.log("user.created", { userId }); }
}
```

---

## Next.js (when `backend: nextjs`)

Use `pino` with `pino-pretty` (dev) directly in route handlers and server actions.

```ts
// src/lib/logger.ts
import pino from "pino";
export const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });
```

```ts
// src/app/api/users/route.ts
import { logger } from "@/lib/logger";
export async function POST(req: Request) {
  logger.info({ method: "POST", path: "/api/users" }, "incoming request");
  // ...
}
```

---

## Log fields reference

| Field | Type | Always? | Notes |
|-------|------|---------|-------|
| `requestId` | string (UUID) | Yes | Set by request-logger middleware |
| `userId` | string | When authed | From JWT/session |
| `event` | string | Yes | Namespaced: `resource.action` (e.g. `user.login`) |
| `duration` | string | HTTP logs | `${ms}ms` |
| `statusCode` | number | HTTP logs | Final response status |
| `error.message` | string | Errors | Never the full stack in prod |
| `error.stack` | string | Dev only | Strip in NODE_ENV=production |

## Secrets masking

```ts
// Never log these — mask before logging
const MASKED_FIELDS = ["password", "passwordHash", "token", "secret", "apiKey", "authorization"];

function maskSensitive(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [
      k,
      MASKED_FIELDS.some((f) => k.toLowerCase().includes(f)) ? "***" : v,
    ]),
  );
}
```

## `.env.example` additions

```
LOG_LEVEL=info                  # debug | info | warn | error
LOG_FORMAT=json                 # json (prod) | pretty (dev)
```

## Package additions

```bash
# Express
npm install winston
npm install --save-dev @types/winston   # if not bundled

# NestJS
npm install nestjs-pino pino-http pino-pretty

# Next.js
npm install pino pino-pretty
```
