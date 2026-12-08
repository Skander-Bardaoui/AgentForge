---
name: symfony-http-client
description: Call third-party APIs from Symfony with scoped clients, timeouts, retries, and described errors. Use when integrating an external HTTP service or debugging timeouts and failures.
---

# Symfony HTTP client

## When to use this skill

Use this skill when calling an external API, configuring an integration client, or testing HTTP-dependent code.

## Rules

- Define a scoped client per integration in `config/packages/framework.yaml`, with base URI and default headers. Do not build URLs in services.
- Set both `timeout` and `max_duration`. A request without a timeout can block workers indefinitely.
- Add `retry_failed` only for idempotent requests, with a bounded number of retries and backoff.
- Check status codes explicitly. `toArray()` throws on non-2xx; catch and convert to a domain error with context.
- Stream large downloads instead of loading them into memory.
- Send a correlation header and propagate trace context to make integration failures traceable.
- Use `MockHttpClient` or `MockResponse` in tests; never call real networks in unit tests.

## Scoped client

```yaml
# config/packages/framework.yaml
framework:
  http_client:
    scoped_clients:
      payments.client:
        base_uri: '%env(PAYMENTS_API_URL)%'
        headers:
          Authorization: 'Bearer %env(PAYMENTS_API_TOKEN)%'
          Accept: 'application/json'
        timeout: 5
        max_duration: 15
        retry_failed:
          max_retries: 2
          delay: 200
```

## Client service

```php
final class PaymentsClient
{
    public function __construct(
        #[Autowire(service: 'payments.client')]
        private HttpClientInterface $client,
    ) {}

    public function capture(string $paymentId, int $amountMinor): void
    {
        try {
            $response = $this->client->request('POST', "/payments/{$paymentId}/capture", [
                'json' => ['amount' => $amountMinor],
                'headers' => ['X-Correlation-Id' => $this->correlationId()],
            ]);
        } catch (TransportExceptionInterface $exception) {
            throw new PaymentGatewayUnavailable(previous: $exception);
        }

        if ($response->getStatusCode() >= 400) {
            throw new PaymentRejected($paymentId, $response->getStatusCode());
        }
    }
}
```

## Tests

```php
$client = new MockHttpClient(new MockResponse('', ['http_code' => 500]));
$service = new PaymentsClient($client);

$this->expectException(PaymentRejected::class);
$service->capture('pay_1', 1200);
```

## Gotchas

- Retrying a `POST` without an idempotency key can duplicate a payment. Scope retries to safe verbs.
- `max_duration` is an overall cap including retries; keep it aligned with the queue's timeout.
- Interpolating user input into the request path enables path traversal. Encode or validate identifiers.
- Base URI with a trailing slash and paths with a leading slash resolve predictably in Symfony, but mixed configurations produce double slashes; keep one convention.
- Logging full responses leaks tokens and personal data. Log status, duration, and a correlation id.

## Review checklist

- Is each integration a scoped client?
- Are timeouts and retries explicit and safe for the verb?
- Are failures translated into domain errors?
- Are identifiers validated before building URLs?
- Do tests use the mock client?
