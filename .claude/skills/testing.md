---
name: testing
domain: quality
description: Vitest unit tests, Supertest API integration, Cypress E2E. Use when adding tests for any new code, or when the coverage gate fails.
owner_agents: [test-agent, api-generator-agent, ui-builder-agent]
---

# Skill: Testing

Runners from `project.yaml`: Vitest (unit), Supertest (API), Cypress (E2E).
Coverage gate: ≥ 80%. Tests in `tests/unit`, `tests/api`, `cypress/e2e`.

## The pyramid — how much of each

- **Many unit tests** (fast, isolated): services, pure functions, validation, guards.
- **Some API/integration tests**: a route end-to-end against a real test DB.
- **Few E2E tests**: critical user journeys only (login, checkout). They're slow and
  flaky — reserve for paths where breakage is unacceptable.

## What makes a good test

- **Test behavior, not implementation.** Assert outputs and side effects, not that a
  private method was called.
- **One reason to fail per test.** Arrange–Act–Assert, named for the behavior.
- **Cover the edges:** empty, boundary, invalid input, the unhappy path, authz denial.
  Happy-path-only is a review blocker.
- **Deterministic.** No real network, no real time (`vi.useFakeTimers()`), no shared
  mutable state between tests.

## Unit (Vitest)

```ts
// tests/unit/post-service.test.ts
import { describe, it, expect, vi } from "vitest";
import { postService } from "@/lib/services/post";

describe("postService.create", () => {
  it("rejects an empty title", async () => {
    await expect(postService.create({ title: "", body: "x", authorId: "u1" }))
      .rejects.toThrow(/title/i);
  });

  it("persists a valid post", async () => {
    const db = { post: { create: vi.fn().mockResolvedValue({ id: "p1" }) } };
    const post = await postService.create({ title: "Hi", body: "x", authorId: "u1" }, db);
    expect(post.id).toBe("p1");
    expect(db.post.create).toHaveBeenCalledOnce();
  });
});
```

## API integration (Supertest, against a test DB)

```ts
// tests/api/posts.test.ts
import request from "supertest";
import { app } from "@/server/app";

it("rejects unauthenticated create with 401", async () => {
  const res = await request(app).post("/api/posts").send({ title: "x", body: "y" });
  expect(res.status).toBe(401);
  expect(res.body.code).toBe("UNAUTHORIZED");
});

it("a USER cannot hit an admin route (403)", async () => {
  const res = await request(app).delete("/api/admin/posts/p1").set("Cookie", userSession);
  expect(res.status).toBe(403);
});
```

For tRPC, use a server-side caller: `appRouter.createCaller(ctx)` and assert on the
returned data / thrown `TRPCError`.

## E2E (Cypress) — critical journeys only

```ts
// cypress/e2e/create-post.cy.ts
it("logged-in user creates a post and sees it in the feed", () => {
  cy.login("demo@example.com");
  cy.visit("/posts/new");
  cy.findByLabelText(/title/i).type("My first post");
  cy.findByRole("button", { name: /save/i }).click();
  cy.findByText("My first post").should("be.visible");
});
```

## Commands

```bash
npm test            # vitest run, all unit + api
npm run test:watch      # vitest --watch (dev)
npm run test:coverage   # enforce ≥ 80%
npx cypress run     # e2e headless (CI)
```

## Checklist before done

- [ ] New service/function has unit tests incl. edge + unhappy paths.
- [ ] New endpoint has an API test incl. auth (401) and authz (403) cases.
- [ ] New critical journey has one E2E test (skip for non-critical UI).
- [ ] Coverage ≥ 80%; no skipped/`.only` tests committed.
- [ ] Tests deterministic — no real network/time/random.
