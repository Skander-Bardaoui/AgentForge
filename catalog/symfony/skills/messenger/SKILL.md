---
name: symfony-messenger
description: Route Symfony Messenger messages through transports with retries, transactions, and supervised workers. Use when adding async work, configuring transports, or handling failed messages.
---

# Symfony Messenger

## When to use this skill

Use this skill when moving work to a queue, configuring transports, or debugging retries and failed messages.

## Rules

- Define messages as small readonly DTOs with serializable fields. Never put entities or service references in a message.
- Route messages to transports explicitly in `config/packages/messenger.yaml`. Do not rely on the default transport for everything.
- Use the `doctrine_transaction` middleware for synchronous writes so dispatch happens after commit. Use `dispatchAfterCurrentBus` only for intended chained messages.
- Configure retry strategy per transport and a failure transport. Failed messages need an owner and a replay procedure.
- Make handlers idempotent. At-least-once delivery is the default contract.
- Consume with bounded `--time-limit` and `--memory-limit` under systemd or Supervisor; restart workers on deploy.
- Propagate tenant, locale, and correlation data through envelopes/stamps, not globals.

## Configuration

```yaml
# config/packages/messenger.yaml
framework:
  messenger:
    failure_transport: failed

    transports:
      async:
        dsn: '%env(MESSENGER_TRANSPORT_DSN)%'
        retry_strategy:
          max_retries: 5
          delay: 1000
          multiplier: 2
          max_delay: 60000
        options:
          auto_setup: false
      failed:
        dsn: 'doctrine://default?queue_name=failed'

    routing:
      'App\Message\SendOrderConfirmation': async
```

## Message and handler

```php
final readonly class SendOrderConfirmation
{
    public function __construct(public string $orderId) {}
}
```

```php
#[AsMessageHandler]
final class SendOrderConfirmationHandler
{
    public function __construct(private MailerInterface $mailer, private OrderRepository $orders) {}

    public function __invoke(SendOrderConfirmation $message): void
    {
        $order = $this->orders->find($message->orderId);

        if ($order === null || $order->confirmationSent()) {
            return;
        }

        $this->mailer->sendOrderConfirmation($order);
        $this->orders->markConfirmationSent($order);
    }
}
```

## Dispatch

```php
$this->bus->dispatch(new SendOrderConfirmation($order->getId()));
```

## Workers

```bash
php bin/console messenger:consume async --time-limit=3600 --memory-limit=256M
```

## Gotchas

- Serializing entities fails or restores stale graphs. Use scalar ids.
- A retry without idempotency sends duplicate emails or charges twice.
- `doctrine_transaction` does not wrap handlers that open their own connection or use another entity manager.
- Workers cache the compiled container; deploy must restart them, not just clear cache on the web nodes.
- A failing message with unlimited retries blocks its transport. Set `max_retries` and inspect the failure transport.

## Review checklist

- Are messages serializable DTOs with ids only?
- Is routing explicit per message class?
- Are retries bounded with a failure transport?
- Do handlers tolerate redelivery?
- Are workers memory- and time-bounded with deploy restarts?
