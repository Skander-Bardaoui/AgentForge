---
name: spring-boot-observability
description: Instrument Spring Boot with Actuator probes, Micrometer metrics, tracing, and structured logging. Use when deploying a service or adding monitoring, metrics, or health checks.
---

# Spring Boot observability

## When to use this skill

Use this skill when adding health probes, metrics, tracing, or structured logs before or after deployment.

## Rules

- Expose only the Actuator endpoints the platform needs. Restrict the base path and gate sensitive endpoints behind the management port and network policy.
- Split liveness (`/actuator/health/liveness`) from readiness (`/actuator/health/readiness`). Liveness must not depend on the database.
- Use Micrometer for metrics and the `Observation` API for timers, counters, and spans so metrics and tracing share one instrumentation path.
- Export with the OTLP registry when the platform provides a collector; keep tag cardinality low (route templates, status classes, not raw URLs or user ids).
- Use structured logging (`logging.structured.format.console=ecs` or the platform's format) with request correlation ids from the trace or server.
- Never log secrets, tokens, or personal data. Truncate stack traces where the log pipeline expects it.
- Verify propagation across messaging and HTTP clients; an untraced outbound call breaks the trace tree.

## Configuration

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,prometheus
  endpoint:
    health:
      probes:
        enabled: true
      show-details: when-authorized
  tracing:
    sampling:
      probability: 0.1
  otlp:
    metrics:
      export:
        url: ${OTEL_EXPORTER_OTLP_ENDPOINT}

logging:
  structured:
    format:
      console: ecs
```

## Custom observation

```java
@Service
public class PricingService {
    private final ObservationRegistry observations;

    public PricingService(ObservationRegistry observations) {
        this.observations = observations;
    }

    public Price quote(QuoteRequest request) {
        return Observation.createNotStarted("pricing.quote", observations)
                .lowCardinalityKeyValue("supplier", request.supplier())
                .observe(() -> doQuote(request));
    }
}
```

```java
@RestController
class QuoteController {
    private final Counter quotes;

    QuoteController(MeterRegistry meters) {
        this.quotes = meters.counter("pricing.quotes");
    }

    @GetMapping("/quotes")
    Quote quote(@RequestParam String supplier) {
        quotes.increment();
        return service.quote(new QuoteRequest(supplier));
    }
}
```

## Gotchas

- Health checks that call remote dependencies on every probe can overwhelm them. Use lightweight readiness checks.
- A liveness probe that fails on database outages causes churn; only liveness failures should restart the process.
- Tagging metrics with user id, raw path, or exception message explodes cardinality and cost.
- Sampling `0.1` for all traffic can miss low-volume critical paths; consider tail sampling at the collector.
- `@Timed` on a method that throws counts the failure differently than `Observation` with an error handler; choose and document one approach.

## Review checklist

- Are liveness and readiness defined correctly?
- Are Actuator endpoints minimized and protected?
- Do custom metrics and spans use low-cardinality tags?
- Is tracing propagated to outbound HTTP and messaging?
- Do logs stay structured, correlated, and redacted?
