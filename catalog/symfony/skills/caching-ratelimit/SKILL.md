---
name: symfony-caching-ratelimit
description: Cache Symfony data with cache contracts and throttle endpoints with RateLimiter, including stampede protection and HTTP caching. Use when caching expensive work or limiting request rates.
---

# Symfony caching and rate limiting

## When to use this skill

Use this skill when caching queries or fragments, configuring HTTP cache, or protecting endpoints from abuse.

## Rules

- Use cache contracts (`CacheInterface::get($key, fn (ItemInterface $item) => ...)`) so the recompute logic stays next to the key and misses are obvious.
- Scope keys by entity, tenant, and inputs. Add a version segment when the shape can change during deploys.
- Always set expiration. Tag invalidation requires a store that supports tags (Redis); confirm the adapter before relying on it.
- Protect expensive hot keys against stampede with `CacheInterface::get` plus early expiration, or a short lock.
- Use HTTP cache attributes (`#[Cache]`) and ESI only for responses that are identical for every caller.
- Configure named `RateLimiter` factories with a storage backend (Redis for multi-instance) and the narrowest identifier: user id, API token, then IP.
- Return 429 with `Retry-After` when a limit trips. Do not reveal remaining quota to unauthenticated callers.

## Cache contracts

```php
use Symfony\Contracts\Cache\ItemInterface;

final class CatalogReader
{
    public function __construct(private CacheInterface $cache, private ProductRepository $products) {}

    public function published(string $tenantId): array
    {
        return $this->cache->get("catalog.v1.{$tenantId}.published", function (ItemInterface $item) use ($tenantId) {
            $item->expiresAfter(300);

            return array_map(ProductResponse::from(...), $this->products->findPublished($tenantId));
        });
    }
}
```

For grouped invalidation with tags:

```php
$this->taggedCache->invalidateTags(["tenant-{$tenantId}"]);
```

## HTTP cache attribute

```php
#[Cache(public: true, maxage: 60, smaxage: 120)]
#[Route('/catalog', methods: ['GET'])]
public function catalog(CatalogReader $reader): JsonResponse
{
    return $this->json($reader->published($this->tenantId()));
}
```

## Rate limiter

```yaml
# config/packages/rate_limiter.yaml
framework:
  rate_limiter:
    api:
      policy: 'sliding_window'
      limit: 120
      interval: '1 minute'
    login:
      policy: 'fixed_window'
      limit: 5
      interval: '1 minute'
```

```php
final class ApiRateLimitSubscriber implements EventSubscriberInterface
{
    public function __construct(
        private RateLimiterFactory $apiLimiter,
        private RateLimiterFactory $loginLimiter,
    ) {}

    public function onRequest(RequestEvent $event): void
    {
        $request = $event->getRequest();
        $key = $request->getUser()?->getId() ?? $request->getClientIp();
        $limit = $this->apiLimiter->create($key)->consume(1);

        if (! $limit->isAccepted()) {
            throw new TooManyRequestsHttpException($limit->getRetryAfter()->getTimestamp() - time());
        }
    }
}
```

## Gotchas

- The default cache adapter is per-host by default in some environments; a per-instance cache is not shared across containers.
- Tag invalidation on the filesystem adapter is unavailable. Confirm the cache store before using tags.
- Rate limiting by IP behind a proxy without trusted proxies limits the proxy, not the client.
- `CacheInterface` catches exceptions from the callback only if configured; a failing recompute can surface as a cache error.
- Caching responses with `Vary` mistakes (missing authorization or tenant headers) leaks data across callers.

## Review checklist

- Are keys scoped and versioned?
- Do cached entries expire, and invalidate on writes where needed?
- Is HTTP caching used only for shared responses?
- Are limiters named, backed by shared storage, and keyed correctly?
- Does a tripped limit return 429 with `Retry-After`?
