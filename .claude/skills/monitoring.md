---
name: monitoring
domain: devops
description: Health checks, metrics collection, error-rate tracking, alerting patterns, and performance observability for Express, NestJS, and Next.js apps.
owner_agents: [logging-agent, deploy-agent]
---

# Skill: Monitoring & Observability

Observability lets you answer three questions in production: **Is it up?** (health),
**Is it fast?** (metrics), **What broke?** (errors/traces). This skill covers all three for
the default and alternate stacks.

## Principles

1. **Health endpoint first.** Every app exposes `GET /api/health` — it's the canary.
2. **Metrics are always counters + histograms.** Track request counts, durations, error
   rates. Everything else is derived.
3. **Alert on symptoms, not causes.** Page on `error_rate > 5%` not on `CPU > 80%`.
4. **Trace across services.** Pass `x-request-id` / `traceparent` headers end-to-end.
5. **Dashboard ≠ monitoring.** A dashboard is for humans; monitoring is for the pager.

---

## Health Check Endpoint

Every generated app must have `GET /api/health` (or `/health` for NestJS/Next.js).
The endpoint must verify the DB connection — a 200 with a broken DB is a silent failure.

### Express (DEFAULT)

```ts
// server/src/routes/health.routes.ts
import { Router } from "express";
import { prisma } from "../config/prisma";

export const healthRouter = Router();

healthRouter.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", db: "connected", uptime: process.uptime() });
  } catch {
    res.status(503).json({ status: "degraded", db: "disconnected" });
  }
});
```

### NestJS (when `backend: nestjs`)

```ts
// src/health/health.controller.ts
import { Controller, Get } from "@nestjs/common";
import { HealthCheck, HealthCheckService, PrismaHealthIndicator } from "@nestjs/terminus";

@Controller("health")
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private prismaHealth: PrismaHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([() => this.prismaHealth.pingCheck("database")]);
  }
}
```

### Next.js (when `backend: nextjs`)

```ts
// src/app/api/health/route.ts
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", db: "connected" });
  } catch {
    return Response.json({ status: "degraded", db: "disconnected" }, { status: 503 });
  }
}
```

---

## Metrics Collection (Express + Prometheus)

Add `prom-client` to the Express server for Prometheus-compatible metrics:

```bash
npm install prom-client
```

```ts
// server/src/config/metrics.ts
import client from "prom-client";

client.collectDefaultMetrics({ prefix: "app_" });

export const httpRequestDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});

export const httpRequestTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "route", "status_code"],
});
```

```ts
// server/src/middlewares/metrics.middleware.ts
import { Request, Response, NextFunction } from "express";
import { httpRequestDuration, httpRequestTotal } from "../config/metrics";

export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const end = httpRequestDuration.startTimer();
  res.on("finish", () => {
    const labels = { method: req.method, route: req.route?.path ?? req.path, status_code: res.statusCode };
    end(labels);
    httpRequestTotal.inc(labels);
  });
  next();
}
```

```ts
// Expose /api/metrics (restrict to internal only in production)
import client from "prom-client";
metricsRouter.get("/metrics", async (_req, res) => {
  res.set("Content-Type", client.register.contentType);
  res.end(await client.register.metrics());
});
```

---

## Error Rate Tracking

Track error rates at the middleware level — no third-party required:

```ts
// server/src/config/metrics.ts (add to existing)
export const errorTotal = new client.Counter({
  name: "app_errors_total",
  help: "Total application errors",
  labelNames: ["type", "route"],
});
```

```ts
// In error-handler.ts
errorTotal.inc({ type: err.name ?? "Error", route: req.path });
```

### Alert rule (Prometheus / Grafana)

```yaml
# Alert: error rate > 5% over 5 minutes
- alert: HighErrorRate
  expr: rate(app_errors_total[5m]) / rate(http_requests_total[5m]) > 0.05
  for: 2m
  labels:
    severity: critical
  annotations:
    summary: "Error rate {{ $value | humanizePercentage }} on {{ $labels.route }}"
```

---

## Performance Tracking

Key metrics to track per endpoint:

| Metric | Threshold (warn) | Threshold (crit) | Source |
|--------|-----------------|-----------------|--------|
| p95 response time | > 500ms | > 2s | `http_request_duration_seconds` histogram |
| Error rate | > 1% | > 5% | Counter ratio |
| DB query time | > 200ms | > 1s | Prisma middleware (see below) |
| Memory usage | > 80% | > 95% | `prom-client` default metrics |

### Prisma query timing middleware

```ts
// server/src/config/prisma.ts
prisma.$use(async (params, next) => {
  const start = Date.now();
  const result = await next(params);
  const duration = Date.now() - start;
  if (duration > 200) {
    logger.warn("slow_query", { model: params.model, action: params.action, duration: `${duration}ms` });
  }
  return result;
});
```

---

## Uptime Monitoring (CI/CD integration)

`deploy-agent` wires health-check polling into the deploy pipeline:

```yaml
# .github/workflows/deploy.yml
- name: Health check
  run: |
    for i in {1..10}; do
      status=$(curl -s -o /dev/null -w "%{http_code}" $APP_URL/api/health)
      [ "$status" = "200" ] && echo "Health OK" && exit 0
      echo "Attempt $i: status $status — retrying in 5s"
      sleep 5
    done
    echo "Health check failed" && exit 1
```

---

## METRICS.md — Run log

Append to `METRICS.md` at the end of every `/implement` run for trend tracking:

```markdown
| Date | Build | Tasks | Coverage | Gate | Duration | Notes |
|------|-------|-------|----------|------|----------|-------|
| 2026-06-23 | todo-app | 9/10 done | server 99%, client 100% | PASS | ~45min | T7 deferred |
```

`pm-agent` owns appending this after each build run — `logging-agent` creates the file on
first setup.

---

## `.env.example` additions

```
METRICS_ENABLED=true            # expose /api/metrics endpoint
METRICS_AUTH_TOKEN=             # bearer token to protect /api/metrics in production
HEALTH_DB_TIMEOUT=3000          # ms before health check reports DB as degraded
```

---

## Packages

```bash
# Express metrics
npm install prom-client

# NestJS observability
npm install @nestjs/terminus @nestjs/axios

# Next.js observability (OpenTelemetry)
npm install @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node
```
