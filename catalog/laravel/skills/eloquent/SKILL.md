---
name: laravel-eloquent
description: Model Laravel data with migrations, indexes, eager loading, and safe bulk operations. Use when designing tables, fixing N+1 queries, or shipping schema changes.
---

# Laravel Eloquent and migrations

## When to use this skill

Use this skill when creating tables, changing relationships, or optimizing Eloquent queries.

## Rules

- Migrations are the only schema source. Never run manual `ALTER TABLE` against shared databases.
- Every foreign key gets a constraint; every column used in `where`, `order by`, or joins gets an index.
- In development, enable `Model::preventLazyLoading()`, `Model::preventSilentlyDiscardingAttributes()`, and `Model::preventAccessingMissingAttributes()` so hidden N+1 and mass-assignment bugs fail loudly.
- Eager-load relationships you render: `with`, `withCount`, `loadMissing`. Never lazy-load inside loops.
- Select only the columns needed: `select('id', 'name')`. Use `toBase()` or query builder for aggregates.
- Process large sets with `chunkById` or `lazy`, never `Model::all()` over production data.
- Wrap multi-row writes in `DB::transaction()` and dispatch side effects with `afterCommit`.
- Do not perform I/O in model events; observers should record intent, not send email.

## Query patterns

```php
$orders = Order::query()
    ->with(['customer:id,name', 'lines.product:id,name'])
    ->withCount('lines')
    ->where('status', OrderStatus::Open)
    ->orderByDesc('created_at')
    ->paginate(20);
```

```php
Order::query()
    ->where('status', OrderStatus::Open)
    ->chunkById(500, function (Collection $orders) {
        foreach ($orders as $order) {
            $this->recalculate($order);
        }
    });
```

## Migration

```php
public function up(): void
{
    Schema::create('order_lines', function (Blueprint $table) {
        $table->id();
        $table->foreignId('order_id')->constrained()->cascadeOnDelete();
        $table->foreignId('product_id')->constrained()->restrictOnDelete();
        $table->unsignedInteger('quantity');
        $table->decimal('unit_price', 10, 2);
        $table->timestamps();

        $table->index(['order_id', 'product_id']);
    });
}
```

Finance values use `decimal`, not `float`. Store currency alongside amounts when multiple currencies exist.

## Gotchas

- `$table->after()` is ignored or unreliable on some database drivers. Order columns for readability, not behavior.
- Eager loading with `select` that omits the foreign key breaks the relationship silently. Always include the key.
- `withCount` plus a `select` that excludes the primary key can produce zero counts.
- Chunking with `chunk` while mutating the filtered column skips rows. Use `chunkById`.
- Rolling back a migration that drops data is impossible; destructive migrations need backups and expand/contract steps.

## Review checklist

- Are all schema changes in migrations with keys and indexes?
- Are rendered relationships eager-loaded?
- Do bulk operations use `chunkById` or `lazy`?
- Are transactions and `afterCommit` used for side effects?
- Is money stored as decimal with an explicit currency?

## Strict mode

```php
// AppServiceProvider::boot()
Model::preventLazyLoading(! app()->isProduction());
Model::preventSilentlyDiscardingAttributes(! app()->isProduction());
```
