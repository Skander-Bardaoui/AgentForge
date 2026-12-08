---
name: spring-boot-messaging
description: Build reliable Kafka producers and consumers in Spring Boot with idempotency, retry topics, and the transactional outbox pattern. Use when publishing events, consuming messages, or handling poison messages.
---

# Spring Boot messaging

## When to use this skill

Use this skill when producing or consuming Kafka events, designing async integration, or debugging duplicate or lost messages.

## Rules

- Publish events that describe facts (`OrderPlaced`) with stable ids and schemas. Consumers must tolerate duplicate delivery.
- Make consumers idempotent: deduplicate on an event id or natural business key inside the same transaction as the effect.
- Prefer database-outbox publishing over dual writes. Write the event row with the business change, then relay to Kafka.
- Keep `enable.auto.commit=false` and manage acknowledgment after the handler succeeds, or rely on a listener container that acknowledges on return.
- Configure `DefaultErrorHandler` with backoff and a dead-letter topic. A failing message must not block the partition forever.
- Design schema evolution: additive optional fields only in minor versions; version breaking changes in a new topic or subject.
- Scale with consumer groups and partition counts deliberately; ordering is guaranteed per partition key only.
- Set producer timeouts and handle send failures. Fire-and-forget sends lose data.

## Producer with outbox relay

```java
@Service
public class OrderService {
    private final OrderRepository orders;
    private final OutboxRepository outbox;
    private final KafkaTemplate<String, String> kafka;

    @Transactional
    public Order place(PlaceOrder command) {
        Order order = orders.save(Order.place(command));
        outbox.save(OutboxEvent.of("orders", order.getId().toString(), toJson(new OrderPlaced(order.getId()))));
        return order;
    }

    @Scheduled(fixedDelay = 1_000)
    public void relay() {
        for (OutboxEvent event : outbox.findUnsent(100)) {
            kafka.send(event.topic(), event.key(), event.payload())
                    .thenRun(() -> outbox.markSent(event.getId()));
        }
    }
}
```

## Consumer

```java
@Service
public class PaymentListener {
    @KafkaListener(topics = "orders", groupId = "payments")
    @Transactional
    public void onOrderPlaced(ConsumerRecord<String, String> record) {
        OrderPlaced event = objectMapper.readValue(record.value(), OrderPlaced.class);

        if (processedEvents.exists(event.id())) {
            return;
        }

        payments.capture(event);
        processedEvents.record(event.id());
    }
}
```

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<String, String> template) {
    return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(template),
            new FixedBackOff(1_000L, 3));
}
```

## Gotchas

- Committing after business work but before the side effect is complete loses the message on crash. Order the acknowledgment last.
- Retrying without idempotency charges customers twice. Deduplication must be transactional with the effect.
- Auto-created topics hide partition and replication mistakes. Create topics with infrastructure code.
- A poison message with unlimited retries stops the partition. Always bound retries and route to a DLT.
- Logging full event payloads leaks personal data and bloats logs.

## Review checklist

- Are events facts with stable ids and additive schema evolution?
- Is every consumer safe under duplicate delivery?
- Is publishing transactional through an outbox or equivalent?
- Are retries bounded with a dead-letter path?
- Are ordering keys and partition counts part of the design?
