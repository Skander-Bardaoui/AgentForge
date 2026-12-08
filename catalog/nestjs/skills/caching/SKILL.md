---
name: nestjs-caching
description: Add NestJS caching with cache-manager v6, explicit keys, TTLs, and write-path invalidation. Use when caching responses or queries, debugging stale data, or reducing repeated work.
---

# NestJS caching

## When to use this skill

Use this skill when adding response or data caching, investigating stale reads, or replacing ad-hoc in-memory maps.

## Rules

- Register `CacheModule` from `@nestjs/cache-manager` with a Keyv-compatible store (memory for tests, Redis for multi-instance deployments).
- Name keys by entity and scope: `orders:list:{status}:{page}` and `orders:item:{id}`. Keys that omit tenant or user scope leak data.
- Use cache-aside: read cache, compute on miss, set with a TTL. Invalidate every key a write can affect.
- Always set a TTL. Unbounded caches become memory leaks and permanent staleness.
- Add jitter to TTLs for hot keys to avoid synchronized expiry (stampede).
- Cache public, shareable data at the HTTP layer with `Cache-Control` where possible instead of in application memory.
- Instrument hit and miss counts before tuning.

## Setup

```ts
// src/app.module.ts
import { CacheModule } from '@nestjs/cache-manager';
import { Keyv } from 'keyv';
import { createCache } from 'cache-manager';

CacheModule.registerAsync({
  isGlobal: true,
  useFactory: async () => ({
    cache: createCache({
      stores: [new Keyv({ ttl: 60_000 })],
    }),
  }),
}),
```

## Cache-aside service

```ts
@Injectable()
export class CatalogService {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly repository: ProductRepository,
  ) {}

  async listPublished(tenantId: string): Promise<Product[]> {
    const key = `catalog:${tenantId}:published`;
    const cached = await this.cache.get<Product[]>(key);
    if (cached) return cached;

    const products = await this.repository.findPublished(tenantId);
    await this.cache.set(key, products, 60_000);
    return products;
  }

  async publish(tenantId: string, productId: string): Promise<void> {
    await this.repository.publish(tenantId, productId);
    await this.cache.del(`catalog:${tenantId}:published`);
  }
}
```

## HTTP caching

```ts
@Get()
@Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=30')
list(): Promise<Product[]> {
  return this.catalog.listPublished(this.tenantId);
}
```

Only use `public` for responses identical for every caller.

## Gotchas

- `@CacheKey` and the legacy string API changed in cache-manager v6; follow the v6 store API instead of older blog snippets.
- Caching a Promise and returning it from a failed request caches the failure. Cache resolved values only.
- Serialization changes values: `Date` returns as a string from Redis stores. Rehydrate or cache strings.
- A write that misses one derived key (counts, lists, detail) leaves inconsistent read models.
- Per-user data under a shared key is a data leak, not just a staleness bug.

## Review checklist

- Does every cache entry have a scoped key and a TTL?
- Are all affected keys invalidated on write?
- Is user or tenant data excluded from shared keys?
- Are failures and empty results handled deliberately?
- Is the cache backend appropriate for the deployment topology?
