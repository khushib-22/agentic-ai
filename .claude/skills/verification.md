---
name: verification
domain: quality
description: Tier-2 verification — prove the built app actually RUNS, not just compiles. Boot it against an ephemeral real DB and exercise a real request; fall back to suggest+ask when no DB can be spun up. Use after the test/gate phase, before release.
owner_agents: [test-agent]
---

# Skill: Verification

"Done" must mean **"it runs"**, not "it type-checks and mocked tests pass." Tests are **Tier 1**
(hermetic — mocks/in-memory, gate every task). This skill is **Tier 2**: boot the real app
against a real (ephemeral) database and make a real request.

## The two tiers (don't conflate)

| Tier | What | When | Needs |
|------|------|------|-------|
| 1 — tests | unit + integration, **DB/network mocked** | per task + final gate | nothing |
| 2 — **verify** | **boot the app + ephemeral DB + a real request** | after the final gate, before release | Docker (auto) or a provided env |

## Tier-2 recipe (automatic when Docker is available)

```bash
ROOT=<build-root>; H="$CLAUDE_PROJECT_DIR/.claude/hooks"

# 1. ephemeral throwaway Postgres (auto-teardown). Exit 3 → no Docker → go to Fallback.
DBURL="$(bash "$H/ephemeral-db.sh" up | tail -1)" || { echo "no docker → fallback"; }

# 2. point the app at it + apply the real migrations (NOT migrate dev)
export DATABASE_URL="$DBURL"
( cd "$ROOT/server" && npx prisma migrate deploy )

# 3. boot the server in the background, wait for health
( cd "$ROOT/server" && npm run start & echo $! > /tmp/verify.pid )
for _ in $(seq 1 30); do curl -fs localhost:4000/api/health && break; sleep 1; done

# 4. exercise ONE real round-trip through the real DB (per the spec's main entity), e.g.:
curl -fs -X POST localhost:4000/api/notes -H 'content-type: application/json' \
     -d '{"title":"verify","description":"smoke"}'      # expect 201
curl -fs localhost:4000/api/notes                        # expect the created row

# 5. teardown — always
kill "$(cat /tmp/verify.pid)" 2>/dev/null || true
bash "$H/ephemeral-db.sh" down
```

Pass = health 200 **and** the real request behaves (201 + the row persisted/returned).
The client side: `npm run build` must succeed (Tier 1 already covers component behavior).

## Fallback (no Docker / can't reach a DB) — suggest + ask

Don't fake it. Report honestly and **ask the user**:
> Tier-1 tests passed (mocked). I couldn't spin up a DB here to verify it live.
> To verify: set `server/.env` `DATABASE_URL`, then `npm run verify` (or:
> `cd server && npx prisma migrate deploy && npm run start`, hit `/api/health`).
> Want me to (a) wait while you provide a DB/env, or (b) mark verify deferred?

## Wire a `verify` script
Generate `server/package.json` → `"verify": "<the recipe above as a script>"` so it's one
command locally and in CI. Keep it hermetic (ephemeral DB), so CI runs it with no secrets.

## Checklist before done
- [ ] Ephemeral DB attempted via `ephemeral-db.sh` (auto) — or the no-Docker fallback used.
- [ ] `prisma migrate deploy` applied real migrations to the real DB.
- [ ] App booted; `GET /api/health` returned 200.
- [ ] At least one **real** write+read round-trip through the DB passed (not mocked).
- [ ] Containers/processes torn down. Verdict reported: VERIFIED / DEFERRED (with why).
