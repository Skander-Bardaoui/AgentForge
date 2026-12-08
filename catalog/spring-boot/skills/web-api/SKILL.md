---
name: spring-boot-web-api
description: Build Spring Boot REST controllers with ProblemDetail errors, bean validation, DTO mapping, and pagination. Use when adding endpoints, validation, or consistent API error responses.
---

# Spring Boot web API

## When to use this skill

Use this skill when adding a controller, validating request bodies, or standardizing error responses. The catalog targets Spring Boot 3.5; note behavior that changes in 4.0.

## Rules

- Use `@RestController` with constructor injection. Controllers parse, validate, call a service, and map to response records.
- Return DTO records, never JPA entities. Lazy relationships and persistence state must not serialize.
- Validate request records with Bean Validation (`@Valid`, `@NotBlank`, `@Size`, `@Email`). For method-level parameters, annotate the controller with `@Validated`.
- Handle errors centrally with `@RestControllerAdvice`. Return `ProblemDetail` (RFC 9457) with stable `type`, `title`, `detail`, and field errors.
- Use `ResponseEntity` only when status or headers vary; a plain return type otherwise.
- Paginate collections with `Pageable` and an explicit maximum page size and stable sort. Do not return `Page` internals blindly; map to a response record.
- Version through the strategy the project chose. Spring Boot 3.5 supports header or path conventions; 4.0 adds first-class `version` attributes on mappings. Keep one strategy.

## Controller

```java
@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderService orders;

    public OrderController(OrderService orders) {
        this.orders = orders;
    }

    @GetMapping
    public PageResponse<OrderResponse> list(
            @RequestParam(required = false) OrderStatus status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC)
            Pageable pageable) {
        return PageResponse.from(orders.list(status, pageable), OrderResponse::from);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse create(@Valid @RequestBody CreateOrderRequest request) {
        return OrderResponse.from(orders.create(request));
    }

    @GetMapping("/{id}")
    public OrderResponse get(@PathVariable UUID id) {
        return OrderResponse.from(orders.get(id));
    }
}
```

## Request and response records

```java
public record CreateOrderRequest(
        @NotBlank @Size(max = 120) String customer,
        @Email @NotBlank String email,
        @NotEmpty @Valid List<OrderLineRequest> lines) {}

public record OrderResponse(UUID id, String customer, BigDecimal total, OrderStatus status,
                            Instant createdAt) {
    static OrderResponse from(Order order) {
        return new OrderResponse(order.getId(), order.getCustomer(), order.getTotal(),
                order.getStatus(), order.getCreatedAt());
    }
}
```

## ProblemDetail advice

```java
@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.UNPROCESSABLE_ENTITY);
        problem.setTitle("Validation failed");
        problem.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .collect(Collectors.toMap(FieldError::getField,
                        error -> Optional.ofNullable(error.getDefaultMessage()).orElse("Invalid value"),
                        (first, second) -> first)));
        return problem;
    }

    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail handleNotFound(OrderNotFoundException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.NOT_FOUND);
        problem.setTitle("Order not found");
        problem.setDetail("No order exists with id " + ex.id());
        return problem;
    }
}
```

## Gotchas

- `@Valid` on a `@RequestBody` record validates its fields; `@Validated` on the class is needed for constraints on path and request parameters.
- Spring Boot 4.0 modularized starters and renamed several artifacts; keep imports consistent with the project's Boot version.
- Returning `Page<T>` exposes Spring internals and changes across versions. Map to your own envelope.
- A `@RestControllerAdvice` that catches `Exception` swallows framework responses such as 404 for unknown paths. Be narrow.
- Field-error maps from `getFieldErrors()` lose duplicates unless a merge function is provided.

## Review checklist

- Are entities excluded from responses?
- Is validation declared on request records and enforced?
- Do errors use one `ProblemDetail` shape?
- Is pagination bounded with a stable sort?
- Is API versioning consistent across controllers?
