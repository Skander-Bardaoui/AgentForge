---
name: spring-boot-architecture
description: Design Spring Boot packages, feature boundaries, configuration, and HTTP adapters that stay testable as the service grows.
---

# Spring Boot architecture

## When to use this skill

Use this skill when creating a Spring Boot service, adding a feature, reviewing package structure, or deciding where transactions, validation, and HTTP concerns belong.

## Target shape

Organize by capability, then separate adapters from application logic:

```text
com.example.orders
  OrderApplication.java
  web/
    OrderController.java
    CreateOrderRequest.java
    OrderResponse.java
  application/
    OrderService.java
    OrderNotFoundException.java
  domain/
    Order.java
    OrderStatus.java
  persistence/
    OrderRepository.java
    OrderEntity.java
```

A feature package may contain subpackages, but it must own its controller, service, domain types, and persistence adapter. Shared infrastructure belongs in a small `platform` or `common` package.

## Rules

1. Controllers translate HTTP. They validate input, call one application service, and map the result to a response.
2. Services own use cases and transaction boundaries. They do not depend on servlet types.
3. Repositories are persistence adapters. Do not leak JPA entities through service or controller signatures.
4. Use constructor injection; never field injection.
5. Prefer immutable records for request and response DTOs.
6. Define typed configuration properties with `@ConfigurationProperties` and validate them at startup.
7. Make cross-cutting behavior explicit: exception advice, request filters, security configuration, and observability.
8. Keep feature packages independent. Shared domain models should be intentionally extracted, not created for convenience.

## Example controller

```java
@RestController
@RequestMapping("/api/orders")
class OrderController {
    private final OrderService orderService;

    OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    OrderResponse create(@Valid @RequestBody CreateOrderRequest request) {
        return orderService.create(request);
    }

    @GetMapping("/{id}")
    OrderResponse get(@PathVariable UUID id) {
        return orderService.get(id);
    }
}
```

## Example service

```java
@Service
class OrderService {
    private final OrderRepository orders;

    OrderService(OrderRepository orders) {
        this.orders = orders;
    }

    @Transactional
    OrderResponse create(CreateOrderRequest request) {
        Order order = Order.create(request.customerId(), request.lines());
        Order saved = orders.save(order);
        return OrderResponse.from(saved);
    }

    @Transactional(readOnly = true)
    OrderResponse get(UUID id) {
        return orders.findById(id)
            .map(OrderResponse::from)
            .orElseThrow(() -> new OrderNotFoundException(id));
    }
}
```

## Configuration

```java
@ConfigurationProperties("orders")
@Validated
public record OrderProperties(
    @NotNull Duration reservationTimeout,
    @Min(1) int maximumLines
) {}
```

Keep environment-specific values in `application-<profile>.yml`. Secrets come from the deployment environment or a secret manager, never from committed YAML.

## Review checklist

- Does each feature own its HTTP, application, domain, and persistence code?
- Are controllers free of repository access and transaction annotations?
- Do services return DTOs or domain types instead of entities?
- Are configuration values typed and validated?
- Can the service be unit-tested without starting a web server?
- Is cross-cutting behavior implemented once rather than copied into controllers?

## Avoid

- A repository-wide layer split that forces unrelated features into shared packages.
- Static service lookups, field injection, or service locators.
- Controllers that catch broad exceptions and return `200 OK`.
- Business logic in entities' setters, filters, or scheduled jobs without a clear boundary.
- Shared mutable singletons that hold request-specific state.
