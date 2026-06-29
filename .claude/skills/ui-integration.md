---
name: ui-integration
domain: frontend
description: Wiring a React + Vite SPA (default) to a backend REST API — typed fetch client, React Query, loading/error/empty states. Use when building UI that talks to the backend.
owner_agents: [ui-builder-agent]
---

# Skill: UI Integration

Default stack: **React + Vite SPA, TypeScript**, Tailwind. The frontend (`client/`) is a
separate app that talks to the Express API (`server/`) over REST. Data access goes through
a **typed fetch client** + **React Query** for caching/loading/error state. The client is
**independent** — it owns its own API/DTO types in `client/src/types` and its form schemas in
`client/src/validations` (zod), mirroring the REST response shape. **No `shared/` package** —
the REST API is the contract. Components in `client/src/components`, pages in `client/src/pages`.

## Typed API client (one place that talks to the server)

```ts
// client/src/lib/api.ts — every call parses the response with the shared schema
import { z } from "zod";

const BASE = import.meta.env.VITE_API_URL ?? "/api";

export async function apiFetch<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    credentials: "include", // send the auth cookie
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw json ?? { code: "ERROR", message: res.statusText }; // standard { code, message }
  return schema.parse(json); // validate at the boundary — no `any`
}
```

## Reading data — React Query

```tsx
// client/src/pages/Posts.tsx
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { postListSchema } from "@/validations/post"; // client-owned

export function Posts() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["posts"],
    queryFn: () => apiFetch("/posts?limit=20", postListSchema),
  });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorView message={(error as { message?: string }).message ?? "Failed"} />;
  if (data.items.length === 0) return <Empty label="No posts yet" />;
  return <PostList posts={data.items} />;
}
```

## Writing data — mutation + invalidate

```tsx
// client/src/components/CreatePost.tsx
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { postSchema, createPostInput } from "@/validations/post"; // client-owned

export function CreatePost() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch("/posts", postSchema, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["posts"] }),
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); create.mutate(readForm(e)); }}>
      {/* fields validated client-side with the SAME createPostInput zod schema */}
      <button disabled={create.isPending}>{create.isPending ? "Saving…" : "Save"}</button>
      {create.error ? <p role="alert" className="text-red-600">{(create.error as { message?: string }).message}</p> : null}
    </form>
  );
}
```

> If the manifest says `framework: next`, use Server Components + route handlers instead
> (fetch on the server, `"use client"` only for interactivity). React Query + the typed
> client above is the default for the Vite SPA.

## Every data-bound view handles four states

1. **Loading** — skeleton or spinner, never a blank flash.
2. **Error** — readable message + retry; render the standard `{ code, message }`. Never a raw stack.
3. **Empty** — explicit "nothing here yet" with a next action, not a zero-row table.
4. **Success** — the data.

Missing one of these is a review blocker (see [post-change-review](post-change-review.md)).

## Forms

- Validate with a **client-owned zod schema** in `client/src/validations` that mirrors the
  API's accepted shape (keep it in sync with the server's contract — no `shared/` package).
- Disable submit while pending; show field-level errors from the `details` in the error shape.
- Optimistic updates only where rollback is cheap; otherwise wait for the server.

## Accessibility & styling (non-negotiable)

- Semantic elements (`button`, `nav`, `label`+`htmlFor`). Interactive ≠ `<div onClick>`.
- Errors get `role="alert"`. Inputs get associated labels.
- Tailwind utility classes; extract repeated clusters into a component, not `@apply` soup.

## Checklist before done

- [ ] Server state via React Query (queryKey + invalidate); local state only for UI.
- [ ] Loading + error + empty + success all handled.
- [ ] Client-owned zod schema (`client/src/validations`) + types (`client/src/types`) for form validation + response parsing — no `any`, no `shared/` (see [ts-strict](ts-strict.md)).
- [ ] All server calls go through the typed `apiFetch` client (one place, `credentials: include`).
- [ ] Keyboard-navigable and labeled.
- [ ] Component test or Cypress flow added — see [testing](testing.md).
