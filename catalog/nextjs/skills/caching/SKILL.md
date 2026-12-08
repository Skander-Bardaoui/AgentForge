---
name: nextjs-caching
description: Control Next.js 16 caching with Cache Components, use cache, cacheLife, and tag-based revalidation. Use when data is stale, a page is incorrectly static or dynamic, or a mutation must refresh cached output.
---

# Next.js caching

## When to use this skill

Use this skill when data does not update after a mutation, a page is unexpectedly static, or you are enabling Cache Components in an existing Next.js 16 app.

## Model

- Next.js 16 replaces `experimental.ppr` and `experimental.dynamicIO` with `cacheComponents: true`. Do not enable the old flags.
- Cached work is opt-in. Functions and components marked with `"use cache"` are cached; everything else renders at request time.
- `cacheLife` sets how long cached output stays fresh. `cacheTag` labels it for targeted invalidation.
- Suspense boundaries wrap request-time data so the static shell can stream early. A route with no dynamic holes needs no caching workaround.

## Configuration

```ts
// next.config.ts
import type { NextConfig } from 'next';

const config: NextConfig = {
  cacheComponents: true,
};

export default config;
```

## Caching a data function

```ts
import { cacheLife, cacheTag } from 'next/cache';
import { db } from '@/lib/db';

export async function listProducts() {
  'use cache';
  cacheLife('hours');
  cacheTag('products');

  return db.product.findMany({ orderBy: { name: 'asc' } });
}
```

Only pass serializable arguments to cached functions. Arguments become part of the cache key; large objects fragment the cache.

## Revalidation after mutations

```ts
'use server';

import { revalidateTag, updateTag } from 'next/cache';
import { db } from '@/lib/db';

export async function renameProduct(id: string, name: string) {
  await db.product.update({ where: { id }, data: { name } });
  updateTag('products');
}
```

- `updateTag(tag)` refreshes immediately and guarantees read-your-writes. Call it from Server Actions only.
- `revalidateTag(tag, 'max')` invalidates the tag for background revalidation; the profile argument is required in Next.js 16.
- `refresh()` re-renders the current route from a Server Action when you do not need a tag.

## Gotchas

- `force-dynamic` is not a caching fix. It disables caching for the route and hides the real data-freshness requirement.
- Caching a function that reads cookies, headers, or the session leaks one user's data to others. Keep user-scoped reads uncached.
- A tag that is never invalidated is indistinguishable from a stale bug. Name tags by entity, not by page.
- `cacheLife` profiles are relative to deployment behavior; verify preview and production separately.
- Client components cannot use `"use cache"`; move the read to a server function.

## Review checklist

- Are the old PPR and dynamicIO flags gone?
- Is each cached function explicitly tagged and lifetime-bound?
- Do mutations update every affected tag?
- Is user-specific data excluded from shared caches?
- Are dynamic sections wrapped in Suspense?
