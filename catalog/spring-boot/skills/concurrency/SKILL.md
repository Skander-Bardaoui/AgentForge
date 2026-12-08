---
name: spring-boot-concurrency
description: Configure Spring Boot virtual threads, executors, @Async, and schedulers without pinning, context leaks, or transaction surprises. Use when tuning throughput or adding background execution.
---

# Spring Boot concurrency

## When to use this skill

Use this skill when enabling virtual threads, adding `@Async` work, sizing executors, or diagnosing blocked requests.

## Rules

- Enable virtual threads with `spring.threads.virtual.enabled=true` only after checking dependencies for pinning: synchronized blocks around blocking I/O, native calls, and some pools still block the carrier thread.
- Virtual threads help I/O-bound work. CPU-bound or database-connection-bound work is still limited by cores and pool sizes; virtual threads do not raise those ceilings.
- Give `@Async` an explicit `TaskExecutor` bean with bounded queueing and a rejection policy. The default executor is not suitable for production.
- Provide an `AsyncUncaughtExceptionHandler`. Without one, async failures vanish.
- Do not rely on `ThreadLocal` state across async boundaries: security context, MDC, and transaction context are not propagated automatically for `@Async`.
- Schedule with a dedicated scheduler and a lock or database guard when multiple instances run.
- Never call an `@Async` or `@Transactional` method on `this`; proxy-based advice is bypassed.

## Virtual threads

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

Check pinning with `-Djdk.tracePinnedThreads=full` during load tests, then remove the flag.

## Async executor

```java
@Configuration
@EnableAsync
public class AsyncConfig implements AsyncConfigurer {
    @Bean("reportExecutor")
    ThreadPoolTaskExecutor reportExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(4);
        executor.setMaxPoolSize(8);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("report-");
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("Async failure in {}", method, ex);
    }
}
```

## Correlation across async work

```java
String traceId = MDC.get("traceId");

CompletableFuture.runAsync(() -> {
    MDC.put("traceId", traceId);
    try {
        service.generateReport();
    } finally {
        MDC.clear();
    }
}, reportExecutor);
```

Use task decorators (`TaskDecorator`) to copy MDC and security context consistently instead of repeating this per call site.

## Gotchas

- `@Async` inside the same bean is a synchronous call. Extract the async method to another bean.
- `@Async` methods returning `void` swallow exceptions unless an uncaught handler is configured.
- Transactions do not span threads. An async step that must be atomic needs its own transaction and a compensating design.
- Schedulers run on every instance by default. Use ShedLock or a database advisory lock for single execution.
- Virtual threads plus blocking JDBC still consume pooled connections; the pool, not the thread type, bounds concurrency.

## Review checklist

- Is the workload actually I/O-bound before enabling virtual threads?
- Does every `@Async` path have an executor, rejection policy, and exception handler?
- Is context (trace, MDC, security) propagated deliberately?
- Are scheduled tasks safe with multiple instances?
- Are proxy self-invocation pitfalls avoided?
