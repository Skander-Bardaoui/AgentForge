---
name: symfony-serialization
description: Shape Symfony JSON with serializer groups, DTOs, ObjectMapper, and explicit formats. Use when exposing entities, consuming arrays, or fixing serialization cycles and formats.
---

# Symfony serialization

## When to use this skill

Use this skill when returning or consuming JSON, mapping arrays to objects, or debugging circular references and date formats.

## Rules

- Serialize DTOs, not entities. Map entities to DTOs in a service or use the `ObjectMapper` (Symfony 7.3+) for array-to-object mapping.
- Define serializer groups per context (`order:read`, `order:admin`) and select them explicitly. Do not serialize everything and hide fields ad hoc.
- Mark write-only or sensitive properties with `#[Ignore]` rather than remembering to exclude them at each call site.
- Handle circular references by mapping to DTOs, not by enabling `circular_reference_handler` globally.
- Serialize dates and money explicitly: ISO 8601 timestamps and integer minor units or formatted decimal strings.
- Use `JsonPath` (7.3+) to extract nested values from third-party payloads instead of hand-written array traversal.
- Keep enums serialized as their backed values; configure `DateTime` formats per serializer context.

## DTO and groups

```php
final readonly class OrderResponse
{
    public function __construct(
        public string $id,
        public string $status,
        public string $createdAt,
        public int $totalMinor,
        #[Context([DateTimeNormalizer::FORMAT_KEY => DateTimeInterface::ATOM])]
        public \DateTimeImmutable $dueAt,
    ) {}
}
```

```php
final readonly class Order
{
    #[Groups(['order:read'])]
    public string $id;

    #[Groups(['order:read', 'order:admin'])]
    public Customer $customer;

    #[Ignore]
    public string $internalReference;
}
```

```php
$json = $this->serializer->serialize($orderResponse, 'json', [
    'groups' => ['order:read'],
]);
```

## ObjectMapper

```php
$dto = $this->objectMapper->map($payload, CreateOrder::class);
```

Object mapping requires typed constructor parameters or public properties. It does not validate; follow with the validator.

## Gotchas

- Returning an entity from a controller with lazy relations triggers loading during serialization and can expose fields you did not intend.
- Global circular reference handlers hide design problems and produce partial graphs. Map explicitly.
- `DateTime` objects serialize to RFC 3339 by default, but contextual formats must be applied consistently or clients parse two shapes.
- Groups on the parent do not automatically include child groups; each nested DTO needs its own group configuration or explicit mapping.
- Denormalizing into readonly classes requires all constructor arguments; missing keys fail with a type error, which is desirable but must be tested.

## Review checklist

- Are responses DTOs with deliberate fields?
- Are serializer groups selected per context?
- Are dates, enums, and money formats explicit?
- Are circular references solved by mapping, not handlers?
- Is object mapping validated before persistence?
