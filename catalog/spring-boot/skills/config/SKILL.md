---
name: spring-boot-config
description: Bind Spring Boot settings with validated @ConfigurationProperties records and profile-specific configuration. Use when adding configuration keys, profiles, or externalized settings.
---

# Spring Boot configuration

## When to use this skill

Use this skill when adding a configuration property, introducing a profile, externalizing settings, or reviewing `@Value` sprawl.

## Rules

- Bind groups of related settings with `@ConfigurationProperties` records. Records give immutability, constructor binding, and compile-time clarity.
- Register binding with `@EnableConfigurationProperties` or `@ConfigurationPropertiesScan`; do not add `@Component` to property records.
- Validate properties with `@Validated` and Jakarta constraints. Fail at startup when a required value is missing or invalid.
- Use profiles (`application-local.yml`, `application-prod.yml`) for environment differences, and environment variables for deploy-time secrets.
- Reference secrets through environment variables or `spring.config.import` from a secret store. Never commit real credentials.
- Use `@Value` only for one-off values in narrow components. Repeated `@Value` groups signal a missing properties record.
- Test binding with `ApplicationContextRunner` instead of booting the full app.

## Properties record

```java
@ConfigurationProperties(prefix = "orders")
@Validated
public record OrderProperties(
        @NotBlank String apiBaseUrl,
        @Min(1) @Max(100) int pageSize,
        @DurationMin(seconds = 1) Duration timeout,
        @Valid Retry retry) {

    public record Retry(@Min(0) int maxAttempts, @DurationMin(millis = 100) Duration backoff) {}
}
```

```java
@SpringBootApplication
@ConfigurationPropertiesScan
public class OrdersApplication {}
```

```yaml
# application.yml
orders:
  api-base-url: ${ORDERS_API_BASE_URL}
  page-size: 20
  timeout: 5s
  retry:
    max-attempts: 3
    backoff: 250ms
```

## Profiles

```yaml
# application-prod.yml
spring:
  datasource:
    url: ${DATABASE_URL}
    username: ${DATABASE_USERNAME}
    password: ${DATABASE_PASSWORD}
```

Activate with `SPRING_PROFILES_ACTIVE=prod`. Do not put environment-specific hosts in the base file.

## Binding test

```java
class OrderPropertiesTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(PropertiesConfig.class);

    @Test
    void failsWhenApiBaseUrlIsMissing() {
        runner.run(context -> assertThat(context).hasFailed());
    }

    @Test
    void bindsNestedValues() {
        runner.withPropertyValues(
                        "orders.api-base-url=https://orders.test",
                        "orders.page-size=25",
                        "orders.timeout=3s",
                        "orders.retry.max-attempts=2",
                        "orders.retry.backoff=100ms")
                .run(context -> assertThat(context.getBean(OrderProperties.class).pageSize()).isEqualTo(25));
    }
}
```

## Gotchas

- `@ConfigurationProperties` records need constructor binding and registration; annotating them as components is unsupported on modern Boot.
- Relaxed binding maps `apiBaseUrl` to `api-base-url`, `API_BASE_URL`, and `api_base_url`; do not rename keys between profiles.
- A missing environment variable resolves to an empty string, not a startup failure, unless validation rejects it.
- Profile files do not remove base properties that are still set; override deliberately.
- Secrets in `application.yml` are packaged into the jar. Use the environment or a secret manager.

## Review checklist

- Are settings grouped into validated records?
- Does startup fail on missing required values?
- Are environment differences isolated to profiles and env vars?
- Are secrets externalized?
- Is binding covered by context-runner tests?
