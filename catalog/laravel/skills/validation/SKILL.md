---
name: laravel-validation
description: Validate Laravel input with FormRequests, custom rules, and safe mass assignment. Use when accepting input, writing custom validation, or fixing validation and 422 responses.
---

# Laravel validation

## When to use this skill

Use this skill when adding an endpoint, writing validation rules, or reviewing how input reaches models.

## Rules

- Validate in a `FormRequest` with `authorize()` and `rules()`. Controllers receive validated data only.
- Read input with `$request->validated()`, never `$request->all()`, when creating or updating models.
- Declare `$fillable` on models that accept mass assignment. Prefer `$guarded = ['id']` only where attributes are genuinely open.
- Scope uniqueness rules: `Rule::unique('orders', 'reference')->ignore($order)`.
- Use `after()` for cross-field rules and custom `Rule` objects for reusable domain validation.
- Validate nested arrays explicitly with dot notation or `array` plus wildcard rules.
- Return 422 responses through Laravel's default validation exception so clients get the `errors` map. Localize messages when the API is user-facing.
- Normalize input with `ConvertEmptyStringsToNull` and `TrimStrings` (default middleware) before rules that depend on emptiness.

## FormRequest

```php
namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Order::class);
    }

    public function rules(): array
    {
        return [
            'customer_id' => ['required', 'uuid', Rule::exists('customers', 'id')->where('tenant_id', $this->user()->tenant_id)],
            'reference' => ['required', 'string', 'max:40', Rule::unique('orders', 'reference')],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.product_id' => [
                'required',
                'uuid',
                Rule::exists('products', 'id')->where('tenant_id', $this->user()->tenant_id),
            ],
            'lines.*.quantity' => ['required', 'integer', 'min:1', 'max:99'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function after(): array
    {
        return [
            function ($validator) {
                $customer = Customer::find($this->input('customer_id'));
                if ($customer?->blocked_at !== null) {
                    $validator->errors()->add('customer_id', 'This customer is blocked.');
                }
            },
        ];
    }
}
```

## Controller use

```php
public function store(StoreOrderRequest $request): OrderResource
{
    $order = $this->orders->place($request->user(), $request->validated());
    return new OrderResource($order);
}
```

## Custom rule

```php
php artisan make:rule AvailableStock
```

```php
public function validate(string $attribute, mixed $value, Closure $fail): void
{
    if ($this->stock->availableFor($value, $this->quantity) <= 0) {
        $fail('The :attribute does not have enough stock.');
    }
}
```

## Gotchas

- `exists` and `unique` run against the database inside validation; multi-tenant rules need a tenant filter or they accept another tenant's ids.
- `validated()` drops unvalidated keys, which is the point. Passing `$request->all()` into `create()` reintroduces mass assignment.
- Wildcard rules validate shape but not cross-line business limits; use `after()` for totals and duplicates within the payload.
- Authorization belongs in `authorize()`; hiding it in rules produces 422 instead of 403.
- `sometimes` skips validation when a field is absent; it does not skip validation when the field is present but empty.

## Review checklist

- Does every write endpoint use a FormRequest?
- Are tenant-scoped uniqueness and existence rules filtered?
- Is only validated data used for writes?
- Are cross-field and nested constraints covered?
- Do authorization failures return 403 and validation failures 422?
