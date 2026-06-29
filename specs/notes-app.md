# Spec: Notes App

**Slug:** `notes-app`
**Build root:** `./notes-app`
**Status:** planned

## Goal

A simple full-stack Notes App. Users can create a note (title + description),
view all notes (newest first), and delete a note. Clean, responsive UI with
loading and error states.

## Stack (resolved against `.agentic/project.yaml`)

- **Backend:** Node.js + Express (TypeScript), layered routes → controllers → services → repositories.
- **DB:** PostgreSQL + Prisma. (User-confirmed.)
- **Frontend:** React 18 + Vite (TypeScript), Axios for HTTP, Tailwind for styling.
- **Shared:** zod schemas in `shared/` (validated FE + BE).
- **Layout:** `notes-app/client` + `notes-app/server` + `notes-app/shared`.

## Data model

`Note`
- `id` — string (cuid), PK
- `title` — string, required, 1..120 chars
- `description` — string, required, 1..2000 chars
- `createdAt` — datetime, default now
- `updatedAt` — datetime, auto

DB table: `notes` (snake_case).

## API surface (REST, base `/api`)

| Method | Path | Body | Returns |
|--------|------|------|---------|
| POST | `/api/notes` | `{ title, description }` | `201` created `Note` |
| GET | `/api/notes` | — | `200` `Note[]` ordered `createdAt desc` |
| DELETE | `/api/notes/:id` | — | `204` no content (404 if missing) |
| GET | `/api/health` | — | `200` `{ status: "ok" }` |

- All input validated with zod (shared schema).
- Error shape: `{ code: string; message: string; details?: unknown }`.
- CORS enabled for the client origin; helmet on.

## UI

- Single page: create-note form (title, description) + notes list (newest first).
- Each note card shows title, description, relative time, and a Delete button.
- Loading state while fetching; error banner on failure; empty state when no notes.
- Responsive (mobile → desktop), accessible form labels.

## Out of scope

- Auth, editing notes, pagination, search, categories.

## Test cases

1. POST valid note → 201, returned note has id + timestamps.
2. POST invalid (empty title / too long) → 400 with error shape.
3. GET returns notes newest-first.
4. DELETE existing → 204; list no longer contains it.
5. DELETE missing id → 404 with error shape.
6. UI: form submit adds note to top of list; delete removes it; error state shows on API failure.
