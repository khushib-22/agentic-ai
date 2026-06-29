# Spec: Edit a note
_status: draft · created: 2026-06-17 · slug: edit-note_

## Goal
A user can edit an existing note's title and description and see the updated note immediately.

## Constraints
- **Full replacement (PUT):** both `title` and `description` are required in the body — the
  request replaces both fields. (No partial/PATCH semantics in this iteration.)
- **Reuse existing bounds** (single source of truth in `@notes-app/shared`): `title` 1..120,
  `description` 1..2000, both trimmed. The update body is identical in shape to the create body.
- **Public**, matching the other note endpoints (no auth in this app). No ownership/role checks.
- `updatedAt` is maintained automatically by Prisma (`@updatedAt`) — never set by the client.
- `id`, `createdAt` are immutable; the client cannot change them.
- **Out of scope:** PATCH/partial updates, optimistic concurrency / version checks, edit history
  or audit log, batch edits, auth/ownership.

## API surface
- **PUT /api/notes/:id** — update a note's title + description.
  - Auth: public.
  - Path param: `id` — non-empty string (reuse `noteIdParamsSchema`).
  - Input (body): `{ title: string; description: string }` — new shared `updateNoteSchema`
    (same fields/bounds as `createNoteSchema`; defined once in `shared/`, re-exported by
    `server/src/validations/note.validation.ts`, used by both the FE form and the BE route).
  - Output: `200` → updated `Note` (bare DTO, ISO date strings — same shape as create/list).
  - Errors: `400` invalid body or empty id; `404` `{ code, message }` when no note has that id.

## DB changes
- **None.** The existing `Note` model already has `title`, `description`, and `@updatedAt`.
  The update is `prisma.note.update({ where: { id }, data: { title, description } })`, which
  bumps `updated_at` automatically. No migration required.

## UI changes
- **Edit affordance on each note** — add an "Edit" action to `note-card` alongside the existing
  delete action.
- **Edit form** — reuse `note-form` in an "edit" mode: prefilled with the note's current title +
  description, submit label "Save changes". On submit it calls the new API and the list reflects
  the change. (Inline-on-card edit or a small modal — implementer's choice; keep it consistent
  with how the create form is presented.)
- **`notes.api.ts`**: add `updateNote(id, input)` → PUT. **`use-notes.ts`**: add an `editNote`
  action that updates the note in local state on success (or refetches).
- **States handled:** loading/submitting (disable form, spinner), error (surface the API
  `{ code, message }` via the existing error-banner), success (form closes, card shows new values),
  empty/no-op (validation blocks empty title/description before submit).

## Test cases
- **Happy path:** PUT with valid title + description → 200, body is the updated note, `updatedAt`
  changed, `createdAt` unchanged.
- **Edit only one field's content:** still send both; the other field's value persists as sent.
- **Validation (400):** missing title, empty/whitespace-only title, title > 120, description > 2000,
  empty body.
- **Not found (404):** PUT a well-formed body to a non-existent id → `{ code, message }`, note table
  unchanged.
- **Immutability:** extra/unknown fields in the body (e.g. `id`, `createdAt`) are ignored/rejected,
  never persisted.
- **UI:** form prefills with current values; submit shows the updated note; API error renders in the
  error banner without losing the user's edits.
- _Auth denials (401/403) — N/A, endpoint is public by design (see Constraints)._

## Agents this will touch
api-generator-agent · ui-builder-agent · test-agent
(no db-agent — no schema change; no auth-agent — public endpoint)
