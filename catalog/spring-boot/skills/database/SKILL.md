---
name: spring-boot-database
description: Model Spring Data JPA persistence, Flyway migrations, transactions, and query performance without leaking entities.
---

# Spring Boot database

## When to use this skill

Use this skill when adding JPA entities, repositories, schema migrations, transactions, or query tuning to a Spring Boot service.

## Persistence layout

Keep database details inside a feature's persistence package:

```text
orders/
  domain/Order.java
  persistence/OrderEntity.java
  persistence/OrderRepository.java
  persistence/OrderMapper.java
```

Application services depend on repository interfaces that return domain types or projections, not JPA entities.

## Schema migrations

Flyway owns the schema. Disable automatic DDL in deployed environments:

```yaml
spring:
  jpa:
    hibernate:
      ddl-auto: validate
  flyway:
    enabled: true
```

```sql
-- src/main/resources/db/migration/V1__create_orders.sql
CREATE TABLE orders (
    id UUID PRIMARY KEY,
    customer_id UUID NOT NULL,
    status VARCHAR(32) NOT NULL,
    total_amount NUMERIC(19, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_orders_customer_id ON orders (customer_id);
```

Never edit an applied migration in a shared environment. Add a new versioned migration.

## Entity example

```java
@Entity
@Table(name = "orders")
class OrderEntity {
    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID customerId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private OrderStatus status;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "order_id", nullable = false)
    private List<OrderLineEntity> lines = new ArrayList<>();

    protected OrderEntity() {}

    // Domain-oriented methods, not public setters for every column.
}
```

## Transactions

- Put `@Transactional` on application service methods that change state.
- Mark read-only queries with `@Transactional(readOnly = true)`.
- Keep transactions short; do not call remote services while holding a database transaction.
- Understand propagation before adding `REQUIRES_NEW`.
- Do not catch exceptions inside a transaction and continue with partial writes unless the use case explicitly supports it.

## Query performance

- Use projections for read endpoints that do not need every column.
- Use pagination with a stable sort for list endpoints.
- Watch for N+1 queries; fetch required associations with `join fetch` or entity graphs when appropriate.
- Add indexes for real query filters, not speculative columns.
- Inspect SQL in tests and staging with `spring.jpa.show-sql` only in local profiles.
- Use database constraints for invariants; application validation is not enough.

## Example query

```java
interface OrderRepository extends JpaRepository<OrderEntity, UUID> {
    @Query("""
        select new com.example.orders.persistence.OrderSummary(
            o.id, o.status, o.totalAmount)
        from OrderEntity o
        where o.customerId = :customerId
        order by o.createdAt desc
        """)
    Page<OrderSummary> findSummaries(UUID customerId, Pageable pageable);
}
```

## Testing

Use Testcontainers with the same database engine as production for migrations, constraints, and non-trivial queries. Test:

- migration from an empty schema,
- unique and foreign-key constraints,
- transaction rollback behavior,
- pagination boundaries,
- representative query plans when performance matters.

## Avoid

- `ddl-auto=update` outside a disposable local database.
- Returning entities with lazy associations from controllers.
- `@Transactional` on controllers.
- Eager loading every association by default.
- Storing money or timestamps in ambiguous types.
- Concatenating user input into JPQL, SQL, or sort expressions.
- Adding indexes without measuring the queries they support.
