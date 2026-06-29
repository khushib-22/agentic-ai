---
name: docker-infra
domain: devops
description: Containerization — multi-stage Dockerfile, Dockerfile.dev, docker-compose for dev/stage, .dockerignore, healthchecks. Use to containerize the app or stand up local infra (db, cache).
owner_agents: [docker-agent]
---

# Skill: Docker Infrastructure

Reproducible environments from dev through stage. Small, secure images; the app plus its
backing services (Postgres, etc.) runnable with one command.

## Principles

1. **Multi-stage builds** — deps → build → slim runtime. Ship only what runs.
2. **Non-root, pinned, slim** — `node:20-slim`, a non-root user, no dev deps in the final stage.
3. **`.dockerignore` mirrors `.gitignore`** plus `node_modules`, `.next`, `.env*` — small
   context, no secrets baked in.
4. **Config via env, never baked.** Secrets come from the runtime, not the image.
5. **One layer per concern**, lockfile copied before source so deps cache.

## Production Dockerfile (multi-stage)

```dockerfile
# 1. deps
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2. build
FROM node:20-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

# 3. runtime
FROM node:20-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN useradd -m app
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/.next ./.next
COPY --from=build --chown=app:app /app/package.json ./
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "start"]
```

`Dockerfile.dev` is simpler: full deps, source mounted, `npm run dev` with hot reload.

## docker-compose (dev / stage)

```yaml
# docker-compose.dev.yml
services:
  app:
    build: { context: ., dockerfile: Dockerfile.dev }
    ports: ["3000:3000"]
    env_file: [.env.local]
    volumes: ["./:/app", "/app/node_modules"]
    depends_on: { db: { condition: service_healthy } }
  db:
    image: postgres:16-alpine
    environment: { POSTGRES_PASSWORD: postgres, POSTGRES_DB: app }
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 5s, retries: 10 }
volumes: { pgdata: {} }
```

Provide `docker-compose.dev.yml` and a `docker-compose.stage.yml` (built image, stage env,
no source mount). Wire `/api/health` into the container HEALTHCHECK — see [deployment](deployment.md).

## Checklist before done

- [ ] Multi-stage Dockerfile; slim, non-root runtime, no dev deps shipped.
- [ ] `Dockerfile.dev` with hot reload; `.dockerignore` excludes node_modules/.env/build.
- [ ] compose for dev (+ stage) with Postgres healthcheck and `depends_on`.
- [ ] No secrets in the image; all config via env.
- [ ] `docker compose -f docker-compose.dev.yml up` boots app + db; health check passes.
