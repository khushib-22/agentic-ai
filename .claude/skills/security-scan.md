---
name: security-scan
domain: quality
description: Security review — dependency audit, secrets detection, OWASP/input checks, auth/headers/CORS, SAST. Use in the pre-push phase and whenever auth, input handling, or dependencies change.
owner_agents: [security-agent]
---

# Skill: Security Scan

Phase: pre-push, alongside the [post-change-review](post-change-review.md) lint/type/sonar
gate. This is the deeper security pass. Findings are graded; criticals block the merge.

## What to check

### Dependencies
- `npm audit --audit-level=high` (or `osv-scanner`). No known high/critical CVEs in the
  dependency tree. Pin and update; don't ship a flagged transitive dep.

### Secrets
- No keys, tokens, passwords, or connection strings in code, history, or logs. Grep for
  obvious patterns; confirm secrets come from env and `.env*` is git-ignored. A real secret
  in the diff is an automatic **block**.

### Input & injection (OWASP)
- Every external input validated with zod at the boundary (see [api-creation](api-creation.md)).
- No string-built SQL — ORM/parameterized only ([db-schema](db-schema.md)).
- No `eval`, no unsanitized HTML injection (XSS), no untrusted redirect targets.

### Auth & access ([auth-patterns](auth-patterns.md))
- Mutating/user-scoped endpoints are guarded; 401 vs 403 correct. No IDOR (a user can't
  act on another user's resource by changing an id). Passwords hashed (argon2id/bcrypt≥12).

### Transport & headers
- Cookies HttpOnly + Secure + SameSite. CORS allow-list (not `*`) for credentialed requests.
- Security headers (CSP, HSTS, X-Content-Type-Options) for web responses.

### SAST (optional, if configured)
- `semgrep --config auto` or CodeQL for static analysis. Triage results; suppress false
  positives with a comment + reason.

## Grading & output

```
SECURITY: <task-id>
deps: ✓ (0 high) | secrets: ✓ | input: ✓ | authz: ✓ | headers: ✓ | sast: ✓
findings:
  - [critical] <file:line> — <issue + fix>      ← blocks merge
  - [warning]  <file:line> — <issue + fix>
  - [info]     <file:line> — <hardening note>
verdict: PASS | BLOCK → <agent> (<reason>)
```

- **Critical** (secret, injection, missing authz, high CVE) → **BLOCK**, bounce to the
  owning agent (auth-agent / api-generator-agent / db-agent).
- **Warning/info** → note for follow-up; don't block unless they compound.

## Checklist before done

- [ ] Dependency audit clean of high/critical (or documented exception).
- [ ] No secrets in code/history/logs.
- [ ] Input validated; no raw SQL / eval / XSS sink.
- [ ] Authz enforced; no IDOR; passwords hashed.
- [ ] Cookies + CORS + security headers correct.
- [ ] Findings graded; criticals bounced, not waved through.
