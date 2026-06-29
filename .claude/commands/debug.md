---
description: Analyze logs, trace errors, and diagnose issues in the running app or test suite — root cause, not workaround.
argument-hint: "<error message, stack trace, failing test name, or symptom description>"
---

# /debug

Systematic root-cause diagnosis. **This is not a search command — it finds the cause and
fixes it**, then adds a test so it can never silently regress.

The input: **$ARGUMENTS** — an error message, a stack trace, a test name that's failing,
or a symptom description ("auth returns 500 after token refresh").

## Do this

1. **Load [debugging](../skills/debugging.md).** Also load [logging](../skills/logging.md)
   if the issue involves missing log context.

2. **Parse the input** — classify the error type:
   - **Runtime error:** unhandled exception, rejected promise, crash log.
   - **Test failure:** a specific test name / file + the failing assertion.
   - **Behavioral bug:** a described symptom (no stack trace).
   - **Build error:** TypeScript type error, missing module, bad import.

3. **Locate the source:**
   - Stack trace → deepest non-`node_modules` frame = the file to open first.
   - Test failure → read the test file to understand the expected contract, then trace into the service.
   - Behavioral bug → check the request log (`x-request-id`) → error log → service → repository.
   - Build error → run `npx tsc --noEmit` and read the first error.
   - **Use `get_impact_radius`** (code-review-graph MCP) before reading files — open only the
     affected set; never grep the whole tree.

4. **Reproduce it:**
   - Write (or run) a **failing test** that demonstrates the bug before touching production code.
   - If the bug is in an API route: write a Supertest test that triggers the error.
   - If in a service: write a Vitest unit test with the inputs that trigger it.

5. **Fix the root cause** (not the symptom):
   - One file, one reason. If the fix spans 3+ files the decomposition may be wrong — ask.
   - Follow the framework-appropriate error handling from [debugging](../skills/debugging.md):
     `AppError` for operational, `asyncHandler` for unhandled promises, typed guards for
     null/undefined.

6. **Run the gate:**
   ```bash
   npx tsc --noEmit           # confirm the fix compiles
   npm run test:coverage       # confirm the new test passes and coverage holds
   ```

7. **Report** (required):
   - Root cause (one sentence).
   - Files changed (links to lines).
   - The new/updated test that covers it.
   - Gate result (PASS / FAIL).

## Guardrails

- **Never suppress errors** (`try {} catch {}` with an empty body, `// eslint-disable`, type
  casting away a real error).
- **Never fake a fix** — if the root cause is unclear after reading the relevant files, say
  so and ask the user for more context (a log snippet, a repro step, the affected environment).
- If the fix requires a schema migration (db-agent territory) or auth change (auth-agent), say
  so and ask the user to route it — don't reach across agent boundaries.

## Example

```
/debug TypeError: Cannot read properties of undefined (reading 'id') at todo.service.ts:34
```

→ Reads `todo.service.ts:34`, finds `req.user.id` accessed before auth guard runs,
  fixes by ensuring the route uses `requireAuth` middleware, adds a Supertest test for
  unauthenticated access returning 401, confirms gate passes.
