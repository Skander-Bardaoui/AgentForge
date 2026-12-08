---
name: django-orm-performance
description: Optimize Django querysets with eager loading, projections, annotations, and bulk operations. Use when lists are slow, N+1 queries appear, or exports time out.
---

# Django ORM performance

## When to use this skill

Use this skill when a list view is slow, a template or serializer triggers repeated queries, or bulk work runs long.

## Rules

- Use `select_related` for foreign keys and one-to-one relations, `prefetch_related` for many-to-many and reverse relations.
- Customize prefetches with `Prefetch(..., queryset=..., to_attr=...)` when you need filtered or ordered children.
- Fetch only needed columns with `only()` or `defer()` on large models, and measure before and after.
- Use `exists()` instead of truthiness checks on querysets, `count()` when only the count is needed, and `values()`/`values_list()` for read paths that do not need model instances.
- Move aggregates into the database with `annotate()`, `Subquery`, and `Exists` instead of loops.
- Process large sets with `iterator(chunk_size=...)`; iterate once and avoid touching the queryset again inside the loop.
- Use `bulk_create` and `bulk_update` for batches, with explicit handling of signals and defaults.
- Add indexes for filter, join, and ordering columns; verify with `QuerySet.explain()`.

## Eager loading

```python
orders = (
    Order.objects.filter(tenant=tenant, status=Order.Status.OPEN)
    .select_related("customer")
    .prefetch_related(
        Prefetch(
            "lines",
            queryset=OrderLine.objects.select_related("product").order_by("position"),
            to_attr="ordered_lines",
        )
    )
    .order_by("-created_at")
)
```

## Aggregate in the database

```python
from django.db.models import Count, Q, Sum

customers = (
    Customer.objects.filter(tenant=tenant)
    .annotate(
        open_orders=Count("orders", filter=Q(orders__status=Order.Status.OPEN)),
        lifetime_total=Sum("orders__total"),
    )
    .filter(open_orders__gt=0)
)
```

## Existence and counts

```python
if Order.objects.filter(tenant=tenant, status=Order.Status.OPEN).exists():
    ...

open_count = Order.objects.filter(tenant=tenant, status=Order.Status.OPEN).count()
```

## Large iteration

```python
for line in OrderLine.objects.filter(order__tenant=tenant).select_related("product").iterator(chunk_size=500):
    export_row(line)
```

## Gotchas

- `prefetch_related` inside a loop per parent recreates the N+1. Prefetch once on the parent queryset.
- Filtering a prefetch without `Prefetch(to_attr=...)` changes which children `all()` returns; be explicit about the attribute name.
- `only()` omitting the primary key still loads it implicitly, but omitting a field accessed later triggers one query per row.
- `bulk_create` does not call `save()` or signals per row and may not return ids on older databases. Plan audit side effects accordingly.
- `iterator()` with a prefetch requires `chunk_size` and cannot be combined with some operations; decode the constraints before using it.

## Review checklist

- Are all rendered relations eager-loaded once?
- Are list queries projecting only needed columns?
- Are aggregates computed in SQL?
- Are indexes present for filter and order columns?
- Are bulk paths and iterators used for large sets?
