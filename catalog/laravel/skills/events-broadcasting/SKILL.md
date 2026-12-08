---
name: laravel-events-broadcasting
description: Use Laravel domain events, queued listeners, and private broadcast channels for side effects and realtime updates. Use when adding events, listeners, or websocket broadcasts.
---

# Laravel events and broadcasting

## When to use this skill

Use this skill when decoupling side effects with events, adding queued listeners, or pushing realtime updates.

## Rules

- Domain events describe something that happened (`OrderPlaced`). They are facts, not commands; commands belong in services.
- Dispatch events for side effects only. The primary write path must not depend on listeners to stay correct.
- Queue listeners with `ShouldQueue` for external work such as email or third-party calls.
- Use `ShouldDispatchAfterCommit` on events that must not fire when the transaction rolls back.
- Broadcast only to authorized channels: private channels for a user or tenant, presence channels for shared rooms, and an authorization callback for each.
- Broadcast minimal payloads. Send ids and changed fields; clients refetch details through the API.
- Use `ShouldBroadcastNow` only when ordering matters more than request latency; otherwise queue broadcasts.

## Event and listener

```php
namespace App\Events;

use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

class OrderPlaced implements ShouldDispatchAfterCommit
{
    use Dispatchable;

    public function __construct(public readonly string $orderId) {}
}
```

```php
namespace App\Listeners;

use App\Events\OrderPlaced;
use Illuminate\Contracts\Queue\ShouldQueue;

class SendOrderConfirmation implements ShouldQueue
{
    public function handle(OrderPlaced $event): void
    {
        // load the order by id and send the confirmation
    }
}
```

## Broadcast event

```php
namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;

class OrderStatusChanged implements ShouldBroadcast
{
    use Dispatchable;

    public function __construct(
        public readonly string $orderId,
        public readonly string $status,
    ) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel("orders.{$this->orderId}")];
    }

    public function broadcastAs(): string
    {
        return 'order.status';
    }

    public function broadcastWith(): array
    {
        return ['id' => $this->orderId, 'status' => $this->status];
    }
}
```

## Channel authorization

```php
// routes/channels.php
Broadcast::channel('orders.{orderId}', function (User $user, string $orderId) {
    return Order::whereKey($orderId)->where('customer_id', $user->id)->exists();
});
```

## Gotchas

- Broadcasting before commit can push a state that the transaction later rolls back. Use `ShouldDispatchAfterCommit` or dispatch after the transaction.
- Public channels expose data to anyone with the channel name. Use private or presence channels for user data.
- Event listeners that throw break the dispatching request unless queued. Queue external calls.
- Broadcast payloads are serialized; models broadcast all fillable fields by default when using `broadcastWith` carelessly.
- No authorization callback on a private channel means any authenticated user can subscribe.

## Review checklist

- Are events past-tense facts with minimal payloads?
- Do external side effects run on the queue?
- Are dispatches tied to commit state?
- Are channels private or presence with authorization?
- Does the primary write path succeed when a listener fails?
