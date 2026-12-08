---
name: laravel-queues-horizon
description: Run Laravel background work with queued jobs, retries, uniqueness, and Horizon supervision. Use when dispatching slow work, scheduling retries, or operating queue workers.
---

# Laravel queues and Horizon

## When to use this skill

Use this skill when moving work out of the request, adding retries or schedules, or operating Horizon.

## Rules

- Implement `ShouldQueue` for anything slow or external: email, exports, webhooks, media processing.
- Configure `$tries`, `$backoff`, and `$timeout` on every job. Defaults retry indefinitely in some drivers and hang workers.
- Make jobs idempotent. Use `ShouldBeUnique` or a business idempotency key, and guard the effect before repeating it.
- Dispatch after commit with `dispatchAfterResponse` when the job must not outlive a rolled-back transaction, or use `afterCommit` on the job.
- Use `WithoutOverlapping` for jobs that must not run concurrently per key.
- Keep payloads small: pass model ids and rehydrate, not serialized graphs.
- Horizon supervisors per queue: `queue`, `balance`, `maxProcesses`, `maxTime`. Restart workers on deploy (`php artisan queue:restart`).
- Test jobs synchronously with `Queue::fake()` and assert dispatch; run one integration test against a real driver.

## Job

```php
namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;

class SendOrderConfirmation implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;
    public int $timeout = 30;
    public array $backoff = [10, 30, 120];

    public function __construct(public readonly string $orderId) {}

    public function middleware(): array
    {
        return [new WithoutOverlapping($this->orderId)->expireAfter(60)];
    }

    public function handle(Mailer $mailer): void
    {
        $order = Order::find($this->orderId);
        if (! $order || $order->confirmation_sent_at !== null) {
            return;
        }

        $mailer->sendOrderConfirmation($order);
        $order->forceFill(['confirmation_sent_at' => now()])->save();
    }

    public function failed(?Throwable $exception): void
    {
        report($exception);
    }
}
```

## Dispatch after commit

```php
$this->orders->create($validated);
SendOrderConfirmation::dispatch($order->id)->afterCommit();
```

## Horizon config

```php
// config/horizon.php
'environments' => [
    'production' => [
        'supervisor-1' => [
            'connection' => 'redis',
            'queue' => ['default', 'emails'],
            'balance' => 'auto',
            'maxProcesses' => 10,
            'maxTime' => 3600,
            'tries' => 5,
        ],
    ],
],
```

## Gotchas

- Model instances in job payloads are re-fetched and can be stale or deleted by the time the job runs. Pass ids.
- `$timeout` must be lower than the queue connection's `retry_after`, or a job is retried while still running.
- Unique jobs release their lock when the job completes, fails, or is released; check semantics for retries.
- `Queue::fake()` in tests hides real serialization issues. Keep one test that pushes to the real driver.
- Horizon requires Redis; a database queue deployment cannot use Horizon.

## Review checklist

- Do slow operations run on the queue?
- Are retries, backoff, and timeouts bounded and consistent with the driver?
- Are jobs idempotent and uniqueness-protected where needed?
- Are dispatches after commit?
- Is worker supervision and restart-on-deploy configured?
