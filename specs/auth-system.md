# Spec: Email/Password Auth System (JWT access-only)
_status: draft · created: 2026-06-16 · slug: auth-system_

## Goal
A user can register with an email and password, log in to receive a short-lived JWT,
use it to access a protected area, and log out — across an Express API and a React UI,
built under `./auth-app`.

## Constraints
- **Strategy:** JWT **access-only** — a single short-lived stateless JWT (default 15m TTL,
  configurable via `JWT_EXPIRES_IN`). **No refresh tokens**, no server-side session store.
- **Password security:** bcrypt hashing (cost ≥ 10); plaintext passwords never stored,
  logged, or returned. Password min length 8.
- **Logout:** client-side token discard (clear stored token). No server-side blocklist.
- **Validation:** all external input validated with zod, shared FE↔BE via `shared/`.
- **Error shape:** `{ code: string; message: string; details?: unknown }`.
- **Secrets:** `JWT_SECRET`, `DATABASE_URL`, `JWT_EXPIRES_IN` via env; `.env.example` only.
- **Out of scope:** refresh tokens, password reset, email verification, OAuth/social login,
  RBAC/roles, rate-limiting beyond a basic guard, MFA, account lockout.

## API surface
- `POST /api/auth/register` — create account. In: `{ email, password }`. Out: `{ user: { id, email, createdAt } }` (201). Public. 409 if email exists.
- `POST /api/auth/login` — authenticate. In: `{ email, password }`. Out: `{ token, user: { id, email } }` (200). Public. 401 on bad credentials.
- `GET /api/auth/me` — current user from JWT. In: `Authorization: Bearer <token>`. Out: `{ user: { id, email, createdAt } }` (200). **user** (401 if missing/invalid/expired token).
- `POST /api/auth/logout` — stateless ack (client discards token). Out: `{ success: true }` (200). Public (no-op server-side).
- `GET /api/health` — health check. Out: `{ status: "ok" }` (200). Public.

## DB changes
- **New model `User`** (table `users`, snake_case):
  - `id` String @id @default(cuid())
  - `email` String @unique
  - `passwordHash` String (`password_hash`)
  - `createdAt` DateTime @default(now()) (`created_at`)
  - `updatedAt` DateTime @updatedAt (`updated_at`)
  - Index: unique on `email`.
- Initial migration `init_users`. No seed data required (optional dev seed: one demo user).

## UI changes
- **Register page** (`/register`) — email + password form; states: idle, submitting, field
  errors (zod), server error (409 email taken), success → redirect to `/dashboard`.
- **Login page** (`/login`) — email + password form; states: idle, submitting, error (401),
  success → store token + redirect to `/dashboard`.
- **Dashboard page** (`/dashboard`) — protected; calls `GET /api/auth/me`, shows the user's
  email; states: loading, error/unauthorized → redirect to `/login`, success. Logout button
  clears token and redirects to `/login`.
- **Auth state:** token persisted (localStorage) via a zustand store + axios interceptor that
  attaches `Authorization`; protected route guard redirects unauthenticated users to `/login`.

## Test cases
- **Register:** happy path 201 + hashed password (never plaintext); duplicate email → 409;
  invalid email / short password → 400 (zod).
- **Login:** correct credentials → 200 + valid JWT; wrong password → 401; unknown email → 401.
- **/me (auth denials):** valid token → 200 + user; **missing token → 401**; malformed/invalid
  token → 401; **expired token → 401**.
- **Logout:** returns 200; subsequent request with discarded token behaves as unauthenticated.
- **UI (E2E):** register → auto-login → dashboard shows email → logout → `/login`; visiting
  `/dashboard` while logged out redirects to `/login`.

## Agents this will touch
db-agent · api-generator-agent · auth-agent · ui-builder-agent · test-agent · scaffold-agent · deploy-agent
