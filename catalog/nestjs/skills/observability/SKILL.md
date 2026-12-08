---
name: nestjs-observability
description: Add NestJS health checks, structured logging, tracing, and graceful shutdown with Terminus, pino, and OpenTelemetry. Use when deploying a service, adding probes, or debugging production behavior.
---

# NestJS observability

## When to use this skill

Use this skill when adding health endpoints, structured logs, tracing, or shutdown handling before or after deployment.

## Rules

- Use `@nestjs/terminus` and split liveness from readiness: `/health/live` proves the process runs, `/health/ready` proves dependencies are reachable.
- Enable shutdown hooks with `app.enableShutdownHooks()`. Close database pools, queues, and cache clients in `onApplicationShutdown`.
- Log structured JSON with pino (`nestjs-pino`), including a request id, method, path, status, and duration. Never use `console.log`.
- Redact authorization headers, cookies, passwords, tokens, and personal data in the logger configuration.
- Initialize OpenTelemetry before the Nest application bootstraps so instrumentation patches the libraries in time.
- Add spans or metrics for business-critical operations with the `Observation`-style API supported by your instrumentation setup; tag with low-cardinality values.
- Keep health endpoints unauthenticated only on internal networks, and exclude them from noisy logs and tracing where appropriate.

## Probes

```ts
// src/health/health.controller.ts
import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HttpHealthIndicator,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly http: HttpHealthIndicator,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 1_500 }),
      () => this.http.pingCheck('cache', `${process.env.REDIS_HEALTH_URL}`),
    ]);
  }
}
```

## Logging

```ts
// src/main.ts
app.useLogger(app.get(Logger));
```

```ts
// src/app.module.ts
LoggerModule.forRoot({
  pinoHttp: {
    level: process.env.LOG_LEVEL ?? 'info',
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    customProps: () => ({ service: 'orders-api' }),
  },
}),
```

## Tracing

```ts
// tracing.ts — imported before AppModule
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

const sdk = new NodeSDK({
  serviceName: 'orders-api',
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();
```

## Gotchas

- `console.log` bypasses redaction and structured fields; it also costs performance on hot paths.
- A readiness probe that checks dependencies on every call can overwhelm them under load. Cache or use lightweight checks.
- Liveness checks must not depend on the database; a database outage should not restart healthy pods.
- Logging full request bodies leaks personal data. Log identifiers and sizes.
- High-cardinality tags (user id, request id, raw URL) explode metric costs. Keep them in traces, not metric labels.

## Review checklist

- Are liveness and readiness distinct and correct?
- Is logging structured, redacted, and request-correlated?
- Does tracing start before other instrumentation targets load?
- Are critical business operations observable?
- Do shutdown hooks release external resources?
