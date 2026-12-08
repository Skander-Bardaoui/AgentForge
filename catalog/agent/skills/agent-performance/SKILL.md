---
name: agent-performance
description: Improve performance by measuring the bottleneck first, changing one thing at a time, and proving the gain against a baseline. Use when work is slow, latency regresses, or resource use grows with data.
---

# Agent performance

## When to use this skill

Use this skill when a page, endpoint, query, build, or batch job is too slow, when latency regresses, or when usage grows faster than data volume.

## Rules

- Define the metric and the target before optimizing: p95 latency, queries per request, memory, bundle size, rows scanned.
- Measure the current baseline with a realistic dataset and the production-like configuration. Save the numbers.
- Profile to find the bottleneck; do not guess. Flame graphs, query plans, and timing logs beat intuition.
- Change one thing per experiment, then re-measure against the baseline on the same workload.
- Optimize the dominant cost first. A ten percent improvement on a one percent cost is noise.
- Prefer eliminating work over making work faster: remove duplicate queries, cache stable results, paginate, avoid over-fetching.
- Add a guard so the gain stays: a benchmark, a query-count assertion, or a budget check in CI.
- Revert optimizations that do not produce a measurable, repeatable gain.

## Measurement examples

```sql
-- Query plan: look for sequential scans and high row counts, not just total time.
explain analyze
select o.id, o.total
from orders o
where o.customer_id = $1
order by o.created_at desc
limit 20;
```

```bash
# Compare builds with the same machine and cache state.
npm run build -- --sourcemap
```

```typescript
// Measure the operation, not the whole request.
const start = performance.now();
const rows = await ordersRepository.findForCustomer(customerId);
console.debug({ ms: performance.now() - start, rows: rows.length }, 'orders.find');
```

## Common bottlenecks

- N plus one queries inside a loop; batch or join.
- Missing index on a filtered or sorted column.
- Re-rendering large lists without stable keys or virtualization.
- Serial network calls that could run in parallel.
- Loading entire collections to display one page.
- Recomputing expensive values on every render.

## Gotchas

- Optimizing without a baseline makes the improvement unverifiable.
- Micro-benchmarks on toy data hide real query plans and cache behavior.
- Caching without invalidation swaps a latency problem for a correctness problem.
- Parallelizing I/O increases load on the dependency; check its limits.
- Local timings vary with hardware, thermal state, and background jobs; compare medians across runs.

## Review checklist

- Is there a baseline and a target metric?
- Does the profile identify the dominant cost?
- Is each change measured independently?
- Is the workload representative of production?
- Is there a guard that detects regression?
- Did the change preserve correctness and tests?
