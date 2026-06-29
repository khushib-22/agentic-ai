---
name: auth-patterns
domain: backend
description: Authentication and authorization — sessions/JWT, tRPC middleware, role guards. Use when protecting endpoints, adding roles, or handling identity.
owner_agents: [auth-agent]
---

# Skill: Auth Patterns

Default: session-based auth (Auth.js / NextAuth) with the Prisma adapter. JWT only for
stateless service-to-service or mobile clients. Auth code lives in `src/server/auth`.

## Why sessions by default

- Server can revoke immediately (delete the session row). JWTs can't be revoked before
  expiry without a denylist — extra infra.
- HttpOnly + Secure + SameSite cookie isn't reachable by JS → no XSS token theft.
- Use JWT when there's no shared session store (multiple backends, mobile). Then keep
  access tokens short-lived (≤15 min) and rotate refresh tokens.

## tRPC auth middleware

```ts
// src/server/api/trpc.ts
import { TRPCError, initTRPC } from "@trpc/server";

const t = initTRPC.context<Context>().create();

const isAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  // Narrow the type so downstream procedures get a non-null user.
  return next({ ctx: { session: { ...ctx.session, user: ctx.session.user } } });
});

export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(isAuthed);
```

## Role guards

```ts
// src/server/auth/guards.ts
import { TRPCError } from "@trpc/server";

export type Role = "USER" | "ADMIN";

export const requireRole = (role: Role) =>
  t.middleware(({ ctx, next }) => {
    if (!ctx.session?.user) throw new TRPCError({ code: "UNAUTHORIZED" });
    if (ctx.session.user.role !== role)
      throw new TRPCError({ code: "FORBIDDEN", message: "Insufficient role" });
    return next();
  });

export const adminProcedure = protectedProcedure.use(requireRole("ADMIN"));
```

**Distinction that matters:** `UNAUTHORIZED` (401) = "I don't know who you are."
`FORBIDDEN` (403) = "I know who you are, you can't do this." Never return 404 to hide
authz failures unless leaking existence is itself a risk.

## JWT (when needed)

```ts
import jwt from "jsonwebtoken";

export const signAccess = (sub: string, role: Role) =>
  jwt.sign({ role }, process.env.JWT_SECRET!, { subject: sub, expiresIn: "15m" });

export const verifyAccess = (token: string) =>
  jwt.verify(token, process.env.JWT_SECRET!) as { sub: string; role: Role };
```

- Secret from env, never committed. Rotate via `JWT_SECRET` + `JWT_SECRET_PREVIOUS`.
- Verify `exp`, `iss`, `aud`. Reject `alg: none` (the library default rejects it — don't override).

## Password handling (if storing credentials)

- Hash with `argon2id` (preferred) or `bcrypt` cost ≥ 12. **Never** store or log plaintext.
- Constant-time compare. Generic "invalid credentials" message — don't reveal which field failed.

## Checklist before done

- [ ] Mutating/user-scoped procedures use `protectedProcedure` (or a role guard).
- [ ] 401 vs 403 used correctly.
- [ ] Secrets read from env; `.env.example` updated.
- [ ] Cookies HttpOnly + Secure + SameSite=Lax (or Strict).
- [ ] No tokens, passwords, or session ids in logs.
- [ ] Authz tested — see [testing](testing.md) (a USER hitting an admin route gets 403).
