---
name: api-creation
domain: backend
description: Patterns for REST handlers (default) and tRPC procedures — input validation, error shapes, and routing. Use when adding or changing any API endpoint.
owner_agents: [api-generator-agent]
---

# Skill: API Creation

Default stack: **Node.js + Express + TypeScript**, REST, zod validation (`backend: express`,
`api_style: rest` in `project.yaml`). Endpoints are **routers + controllers + services**
under `server/src` (`routes/`, `controllers/`, `services/`). Next.js route handlers and
tRPC are documented alternatives — build whatever the manifest/prompt says.

## Principles

1. **Validate at the boundary.** Every input is parsed with a zod schema before it
   touches business logic. Never trust the client.
2. **Thin handlers, fat services.** The route validates, authorizes, and delegates.
   Business logic lives in `server/src/services/*`, not in the route.
3. **One error shape everywhere:** `{ code, message, details? }` via a central error
   middleware. Never leak stack traces or ORM errors to the client.
4. **REST verbs honest.** GET = read (no side effects), POST/PUT/PATCH/DELETE = write.

## Express route (DEFAULT)

```ts
// server/src/routes/auth.ts
import { Router } from "express";
import { z } from "zod";
import { authService } from "../services/auth";
import { validate } from "../middleware/validate";

const registerInput = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
});

export const authRouter = Router();

authRouter.post("/register", validate(registerInput), async (req, res, next) => {
  try {
    const user = await authService.register(req.body); // body already validated + typed
    res.status(201).json(user);
  } catch (err) {
    next(err); // central error middleware maps to { code, message, details? }
  }
});
```

```ts
// server/src/middleware/validate.ts — reusable zod boundary
import type { RequestHandler } from "express";
import type { ZodType } from "zod";

export const validate =
  (schema: ZodType): RequestHandler =>
  (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: "BAD_REQUEST", message: "Invalid input", details: parsed.error.flatten() });
      return;
    }
    req.body = parsed.data;
    next();
  };
```

```ts
// server/src/middleware/error.ts — the single error shape
import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = typeof err?.status === "number" ? err.status : 500;
  res.status(status).json({
    code: err?.code ?? "INTERNAL_SERVER_ERROR",
    message: status === 500 ? "Internal server error" : String(err?.message ?? "Error"),
  });
};
```

Mount routers + middleware in the app, register the router so it's actually served:

```ts
// server/src/app.ts
import express from "express";
import { authRouter } from "./routes/auth";
import { errorHandler } from "./middleware/error";

export const app = express();
app.use(express.json());
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRouter);
app.use(errorHandler); // last
```

## Alternatives (only if the manifest/prompt says so)

- **Next.js route handler** (`framework: next`): `src/app/api/<route>/route.ts` exporting
  `GET`/`POST`; same zod-validate + `{ code, message, details? }` via `NextResponse.json`.
- **tRPC** (`api_style: trpc`): `publicProcedure`/`protectedProcedure` with `.input(zodSchema)`
  in `src/server/api/routers/*`, registered in `root.ts`; map failures to `TRPCError` codes.

## Error code mapping

| Failure                    | `code`                | HTTP |
|----------------------------|-----------------------|------|
| Invalid input              | `BAD_REQUEST`         | 400  |
| Not authenticated          | `UNAUTHORIZED`        | 401  |
| Authenticated, not allowed | `FORBIDDEN`           | 403  |
| Resource missing           | `NOT_FOUND`           | 404  |
| Conflict / duplicate       | `CONFLICT`            | 409  |
| Unexpected                 | `INTERNAL_SERVER_ERROR` | 500 |

(Same `code` strings double as tRPC error codes if the project uses tRPC.)

## Checklist before done

- [ ] Input schema with zod; bounds on strings/numbers/arrays.
- [ ] Auth guard on anything mutating/reading user-scoped data — see [auth-patterns](auth-patterns.md).
- [ ] Business logic in a service (`server/src/services`), not the route.
- [ ] Errors go through the central error middleware → standard shape + correct status; no leaked internals.
- [ ] Router mounted in `server/src/app.ts` (Express) — or registered in `root.ts` (tRPC).
- [ ] Tests added — see [testing](testing.md) (Supertest against the Express app).
