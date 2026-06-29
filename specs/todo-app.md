# Spec: Todo App

_status: draft · created: 2026-06-18 · slug: todo-app_

## Goal

A user can add a todo, view all todos, mark one complete/incomplete, and delete it — through a clean React UI backed by a REST API.

## Constraints

- **Stack:** React 18 + Vite + TS (client/) · Node + Express + TS (server/) · Prisma + PostgreSQL. Two independent apps; REST is the contract.
- **No authentication** — a single shared todo list. _Assumption: the prompt names no users/login; auth is out of scope. If multi-user is wanted later, add an auth-agent pass + `userId` ownership._
- **Validation:** all request input validated with zod; standard error shape `{ code, message, details? }`.
- Performance: list endpoint returns all todos (no pagination needed at this scale).
- **Out of scope:** auth/roles, pagination, due dates, tags/labels, categories, reminders, real-time sync.

## API surface

Base path `/api/todos`. All endpoints public.

- `GET /api/health` — liveness probe; `{ status: "ok" }`.
- `GET /api/todos` — list all todos, newest first; → `Todo[]`.
- `POST /api/todos` — create; input `{ title: string (1..255) }`; → `Todo` (201).
- `PATCH /api/todos/:id` — update title and/or completion; input `{ title?: string (1..255); completed?: boolean }`; → `Todo`. 404 if missing.
- `DELETE /api/todos/:id` — delete; → 204 No Content. 404 if missing.

`Todo` shape: `{ id: string; title: string; completed: boolean; createdAt: string; updatedAt: string }`.

## DB changes

- **New model `Todo`** (table `todos`):
  - `id` String `@id @default(uuid())`
  - `title` String
  - `completed` Boolean `@default(false)`
  - `createdAt` DateTime `@default(now())`
  - `updatedAt` DateTime `@updatedAt`
  - Index on `createdAt` (list ordering).
- Initial migration + a small seed (a few example todos).

## UI changes

- **TodoPage** (single route `/`): heading, add-todo form, todo list.
- **Components:** `TodoForm` (controlled input + add button), `TodoList`, `TodoItem` (checkbox to toggle complete, title with strikethrough when done, delete button).
- **States handled:** loading (initial fetch), error (failed request, with retry), empty ("No todos yet"), success (rendered list); optimistic or post-response refresh on mutations.
- Wired to the API via an axios client + a per-resource todo service; `VITE_API_URL` env.

## Test cases

- **Happy paths:** create todo → appears in list; toggle complete → `completed` flips; delete → removed; GET returns seeded list.
- **Edge cases:** create with empty/whitespace title → 400; create with title > 255 chars → 400; PATCH/DELETE unknown id → 404; PATCH with no fields → 400.
- **UI:** empty state renders; error state renders on failed fetch; toggling reflects in UI.
- _(No auth denials — endpoints are public by design.)_

## Agents this will touch

scaffold-agent · tooling-agent · db-agent · api-generator-agent · ui-builder-agent · test-agent · docker-agent · docs-agent · sonar-agent · security-agent
