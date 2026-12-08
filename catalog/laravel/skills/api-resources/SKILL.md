---
name: laravel-api-resources
description: Shape Laravel API responses with JsonResource classes, conditional relationships, stable pagination, and consistent errors. Use when building JSON endpoints or versioning an API.
---

# Laravel API resources

## When to use this skill

Use this skill when exposing JSON, adding pagination, wrapping relationships, or defining API error shapes.

## Rules

- Use `JsonResource` / `ResourceCollection` for every API response. Never return models directly; attributes leak and change shape.
- Use `whenLoaded`, `whenCounted`, and `whenHas` for optional relationships. Do not trigger lazy loading inside a resource.
- Keep the pagination envelope stable: `{ data, meta: { current_page, last_page, per_page, total }, links }`. Clients build on it.
- Serialize dates explicitly with ISO 8601 and money as strings or integer minor units. Do not let `decimal` casts serialize as floats.
- Define one error shape for the API: `{ message, errors?, code }`. Validation errors follow Laravel's `errors` map.
- Version route groups when a breaking change is unavoidable; prefer additive fields.
- Keep resources presentational. Business logic and queries stay in services or controllers.

## Resource

```php
namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'customer' => $this->whenLoaded('customer', fn () => [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
            ]),
            'lines' => OrderLineResource::collection($this->whenLoaded('lines')),
            'lines_count' => $this->whenCounted('lines'),
            'total' => $this->total->toDecimalString(),
            'status' => $this->status->value,
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
```

## Controller

```php
public function index(IndexOrdersRequest $request): AnonymousResourceCollection
{
    $orders = Order::query()
        ->with(['customer:id,name'])
        ->withCount('lines')
        ->filter($request->validated())
        ->orderByDesc('created_at')
        ->paginate(20);

    return OrderResource::collection($orders);
}
```

## Route group

```php
Route::prefix('v1')->group(function () {
    Route::apiResource('orders', OrderController::class)->only(['index', 'show', 'store']);
});
```

## Gotchas

- `whenLoaded` returns `MissingValue` when the relation is not loaded, silently omitting a key clients expect. Load relations in the controller.
- Resource collections ignore the paginator's `withQueryString` unless configured; filters must survive page links.
- `toArray` runs per model; an unloaded relationship inside it causes N+1 for every row.
- Casting `decimal` to `float` in a resource loses precision. Format from the decimal string.
- Using `response()->json($model)` anywhere reopens the leak the resources closed.

## Review checklist

- Do all endpoints return resources?
- Are optional relationships conditional and preloaded?
- Is the pagination envelope consistent across endpoints?
- Are dates, money, and enums serialized deliberately?
- Is the error shape documented and uniform?
