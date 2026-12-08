---
name: nestjs-config
description: Load typed NestJS configuration from environment variables with schema validation and namespaced config. Use when adding env vars, settings modules, or per-environment configuration.
---

# NestJS configuration

## When to use this skill

Use this skill when adding an environment variable, a settings module, or a per-environment value, or when reviewing where configuration is read.

## Rules

- Register `ConfigModule.forRoot({ isGlobal: true, cache: true, validate })` once in the root module. The app must fail at boot when required variables are missing or malformed.
- Validate with one zod (or Joi) schema. Cast booleans, ports, URLs, and numbers explicitly; environment values are strings.
- Group related settings with `registerAs('database', () => ({...}))` and inject the namespaced config. Do not read `process.env` outside bootstrap and config files.
- Use `ConfigService.getOrThrow()` for required values. `get()` with a default hides a missing secret.
- Never commit real secrets. Keep `.env` for local development, `.env.example` with empty placeholders, and the deployment secret store for production.
- Do not bake `.env` files into container images.

## Schema

```ts
// src/config/env.validation.ts
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  JWT_SECRET: z.string().min(32),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    throw new Error(`Invalid environment: ${result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  }

  return result.data;
}
```

## Registration

```ts
// src/config/database.config.ts
import { registerAs } from '@nestjs/config';

export const databaseConfig = registerAs('database', () => ({
  url: process.env.DATABASE_URL!,
  poolSize: Number(process.env.DATABASE_POOL_SIZE ?? 10),
}));
```

```ts
// src/app.module.ts
ConfigModule.forRoot({
  isGlobal: true,
  cache: true,
  envFilePath: ['.env.local', '.env'],
  validate: validateEnv,
  load: [databaseConfig],
}),
```

## Consumption

```ts
import { Inject } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { databaseConfig } from '../config/database.config';

constructor(
  @Inject(databaseConfig.KEY) private readonly database: ConfigType<typeof databaseConfig>,
) {}
```

## Gotchas

- `ConfigModule` is loaded after modules that inject it if registration order is wrong; keep `forRoot` first in imports.
- `cache: true` means values are read once; tests that mutate `process.env` after boot need a fresh module.
- Validation that runs after a service has already constructed does not protect boot. Validate in config loading.
- Parsing `'false'` with `Boolean` yields `true`. Use schema coercion.
- Secrets logged through config objects leak into structured logs; redact config dumps.

## Review checklist

- Is every required variable in a schema with types and bounds?
- Does the app refuse to start with invalid configuration?
- Is `process.env` read only in bootstrap and config files?
- Are namespaced configs injected instead of string keys everywhere?
- Are secrets absent from the repository and public logs?
