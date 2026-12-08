---
name: django-caching
description: Cache Django data with Redis, scoped keys, fragment caching, and safe invalidation. Use when caching querysets, views, or sessions, or fixing stale or leaked cached data.
---

# Django caching

## When to use this skill

Use this skill when adding a cache layer, invalidating cached pages, or diagnosing stale or cross-user cached data.

## Rules

- Configure `CACHES` with Redis for multi-instance deployments; the local-memory cache is per-process and lost on restart.
- Name keys with a prefix, version segment, and scope: `catalog:v2:{tenant_id}:published`. Include the tenant or user whenever data is not shared.
- Always set a timeout. `None` means the key never expires in Django's cache API.
- Use `cache.get_or_set(key, callable, timeout)` for cache-aside. Cache resolved values, not exceptions.
- Invalidate through model signals (`post_save`, `post_delete`) or service-layer calls, and prefer deleting scoped keys over `clear()`.
- Use per-view and template fragment caching only for output identical for every user; authenticated pages usually need `Vary: Cookie` or no caching.
- Add stampede protection for expensive misses: a short cache lock or randomized timeout.
- Do not cache querysets; evaluate to lists of primitives or DTOs.

## Configuration

```python
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": env("REDIS_URL"),
        "TIMEOUT": 300,
        "KEY_PREFIX": "agentforge",
        "VERSION": 1,
    }
}
```

## Cache-aside

```python
from django.core.cache import cache


def published_products(tenant_id: str) -> list[dict]:
    key = f"catalog:{tenant_id}:published"
    cached = cache.get(key)

    if cached is not None:
        return cached

    rows = list(
        Product.objects.filter(tenant_id=tenant_id, published_at__isnull=False)
        .values("id", "name", "slug")
    )
    cache.set(key, rows, timeout=300)
    return rows
```

## Invalidation

```python
@receiver(post_save, sender=Product)
def invalidate_catalog(sender, instance: Product, **kwargs) -> None:
    cache.delete(f"catalog:{instance.tenant_id}:published")
```

## Fragment caching

```django
{% load cache %}
{% cache 300 product_card product.id product.updated_at %}
  {% include "catalog/_product_card.html" with product=product %}
{% endcache %}
```

The cache key must include everything that changes the fragment; `product.updated_at` prevents stale cards.

## Gotchas

- `cache.clear()` wipes every key for the application, including sessions if they share the store. Delete scoped keys instead.
- Caching `None` is indistinguishable from a miss with `cache.get`; use a sentinel when absence is meaningful.
- `Vary: Cookie` with per-user fragments multiplies entries; prefer caching rendered fragments with explicit user scoping.
- Redis eviction under memory pressure silently drops keys; size the instance and monitor evictions.
- Querysets are lazy and not serializable across cache backends reliably. Evaluate first.

## Review checklist

- Are keys prefixed, versioned, and scoped?
- Do all entries have timeouts?
- Is invalidation wired to writes?
- Are user-specific pages excluded from shared caches?
- Is stampede protection present for hot keys?
