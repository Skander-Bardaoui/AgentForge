---
name: spring-boot-caching
description: Use Spring cache abstraction and Redis correctly with scoped keys, TTLs, eviction, and stampede protection. Use when caching reads, introducing Redis, or fixing stale values.
---

# Spring Boot caching

## When to use this skill

Use this skill when adding `@Cacheable`, configuring Redis, or diagnosing stale or inconsistent cached data.

## Rules

- Define named caches with TTLs in configuration. Do not let every `cacheNames` string create an accidental new cache.
- Choose keys that include every input and the tenant or user scope when data is not shared. Default key generation ignores method context.
- Remember proxy semantics: `@Cacheable` and `@CacheEvict` only apply when the call crosses a bean proxy. Self-invocation bypasses the cache.
- Evict or update every cache a write affects. Prefer targeted eviction over `allEntries = true`.
- Do not cache `null` unless the absence is meaningful, and configure how it is stored.
- Guard hot keys against stampede: TTL jitter, request coalescing, or a short lock when recomputation is expensive.
- The JPA second-level cache is unrelated to the Spring cache abstraction. Do not enable both for the same entity without a reason.

## Configuration

```yaml
spring:
  cache:
    type: redis
    redis:
      time-to-live: 60s
      key-prefix: "orders:"
      use-key-prefix: true
  data:
    redis:
      url: ${REDIS_URL}
```

## Cache-aside

```java
@Service
public class ProductService {
    private final ProductRepository repository;

    @Cacheable(cacheNames = "product", key = "#tenantId + ':' + #productId")
    public Product get(String tenantId, UUID productId) {
        return repository.findByTenantIdAndId(tenantId, productId)
                .orElseThrow(() -> new ProductNotFoundException(productId));
    }

    @CacheEvict(cacheNames = "product", key = "#tenantId + ':' + #productId")
    public void update(String tenantId, UUID productId, UpdateProduct command) {
        repository.update(tenantId, productId, command);
    }

    @Cacheable(cacheNames = "productList", key = "#tenantId")
    public List<Product> list(String tenantId) {
        return repository.findAllByTenantId(tenantId);
    }
}
```

## Gotchas

- A generic key that omits `tenantId` returns another tenant's product. Scope keys deliberately.
- Calling a `@Cacheable` method from inside the same class does not hit the cache.
- `@CacheEvict` on a method that throws does not evict by default; configure `beforeInvocation` only when removal is correct even on failure.
- `ttl: 0` or a missing TTL on the cache means entries live forever in many Redis configurations.
- `@Cacheable` on a method returning a mutable collection hands every caller the same instance; return immutable copies.

## Review checklist

- Are caches named, scoped, and TTL-bound?
- Do keys include tenant, user, and all inputs?
- Are all affected caches evicted on writes?
- Is stampede protection in place for hot keys?
- Are proxy self-invocation and mutable results avoided?
