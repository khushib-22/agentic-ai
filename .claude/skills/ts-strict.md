---
name: ts-strict
domain: quality
description: TypeScript strict-mode patterns and anti-patterns. Use when writing or reviewing any TypeScript — applies to every agent's output.
owner_agents: [api-generator-agent, db-agent, auth-agent, ui-builder-agent, sonar-agent]
---

# Skill: TypeScript Strict

`project.yaml` sets `typescript_strict: true`. This is the baseline `tsconfig`:

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "exactOptionalPropertyTypes": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,
    "moduleResolution": "bundler",
    "paths": { "@/*": ["./src/*"] }
  }
}
```

## Anti-patterns (these fail review)

- **`any`** — the type system off-switch. Use `unknown` and narrow, or write the real
  type. `eslint` bans it (`@typescript-eslint/no-explicit-any`).
- **`as` casts to silence errors** — a cast is a promise to the compiler you can't keep.
  Allowed: narrowing `unknown` after a runtime check, `as const`. Banned: `as SomeType`
  to make a square peg fit.
- **`!` non-null assertion** — replace with a guard (`if (!x) throw`) or optional chaining.
  One legit use: right after a check the compiler can't see (rare).
- **`@ts-ignore` / `@ts-expect-error`** without a comment explaining why and a ticket.
- **Implicit `any` from untyped libs** — add types or a `declare module` shim.

## Patterns that pay off

```ts
// Parse, don't assert — turn unknown input into a typed value at the boundary
const data: unknown = await res.json();
const post = postSchema.parse(data); // now typed, validated. (zod)

// Discriminated unions for state — makes illegal states unrepresentable
type Result<T> =
  | { status: "ok"; data: T }
  | { status: "error"; error: { code: string; message: string } };

// Exhaustive switch — compiler errors if you add a variant and forget a case
function render(r: Result<Post>) {
  switch (r.status) {
    case "ok": return show(r.data);
    case "error": return showError(r.error);
    default: { const _exhaustive: never = r; return _exhaustive; }
  }
}

// noUncheckedIndexedAccess: array access is T | undefined — handle it
const first = items[0];        // Post | undefined
if (!first) return;            // narrow before use
```

- **Infer, don't annotate, return types** for internal functions; annotate exported
  public APIs explicitly so the contract is visible and stable.
- **`type` for unions/shapes, `interface` for objects you expect others to extend.**
- **`satisfies`** to validate a literal against a type without widening it:
  `const config = {...} satisfies Config`.

## Checklist before done

- [ ] Zero `any`. `unknown` + narrowing where input is untyped.
- [ ] No `as` casts except `as const` / post-check narrowing.
- [ ] No `!` assertions; guards instead.
- [ ] Any `@ts-expect-error` has a reason comment.
- [ ] `npx tsc --noEmit` clean — this is a hard gate.
