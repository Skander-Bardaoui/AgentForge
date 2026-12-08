---
name: laravel-caching-locks
description: Cache Laravel reads with scoped keys and tagged invalidation, and coordinate concurrent work with atomic locks. Use when caching queries or views, or guarding jobs against overlap.
---

# Laravel caching and locks

## When to use this skill

Use this skill when adding cache layers, invalidating cached data, or preventing concurrent duplicate work.

## Rules

- Every cached value has a scoped key that names the entity, tenant, and inputs. Never cache user-specific pages under a shared key.
- Always set a TTL. `Cache::rememberForever` is reserved for data that is genuinely immutable.
- Use tags for grouped invalidation on Redis (`Cache::tags(['tenant:'.$tenantId, 'orders'])->remember(...)`). The file and database stores do not support tags.
- Invalidate on writes from services, not scattered controllers. Prefer tags so one flush covers lists, counts, and details.
- Use `Cache::lock('key', $seconds)->block($wait, fn () => ...)` for critical sections. Laravel's lock is owner-scoped and released safely.
- Guard against stampede on hot keys with a short lock, TTL jitter, or `Cache::flexible`.
- Under Octane, state in singletons and static properties survives requests. Never cache per-request data there.

## Cache with tags

```php
public function listPublished(string $tenantId): Collection
{
    return Cache::tags(["tenant:{$tenantId}", 'catalog'])->remember(
        "catalog:{$tenantId}:published",
        now()->addMinutes(5),
        fn () => Product::query()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('published_at')
            ->get(),
    );
}

public function publish(string $tenantId, string $productId): void
{
    Product::findOrFail($productId)->update(['published_at' => now()]);
    Cache::tags(["tenant:{$tenantId}", 'catalog'])->flush();
}
```

## Locks

```php
$lock = Cache::lock("order:{$orderId}:settle", 30);

if (! $lock->get()) {
    return;
}

try {
    $this->settle($orderId);
} finally {
    $lock->release();
}
```

`Cache::lock(...)->block(5, fn () => ...)` waits up to five seconds before throwing `LockTimeoutException`.

## Gotchas

- Tags on a store that does not support them throw or silently behave differently. Confirm the store.
- Flushing a tag flushes everything with that tag; a tenant tag is broader than an entity tag. Choose scope deliberately.
- A lock TTL shorter than the critical section allows a second worker to start. `expireAfter` must exceed the work.
- `Cache::remember` stores the result of the closure; caching a failed request's exception does not happen, but caching an empty result on a transient error does.
- Octane keeps the container warm; cache instances, not request data, in singletons.

## Review checklist

- Does every key include entity, tenant, and inputs?
- Are TTLs and invalidation points explicit?
- Do cached views and lists share a tag with their detail records?
- Are locks scoped, time-bounded, and released in `finally`?
- Is no per-request state held in long-lived singletons?
