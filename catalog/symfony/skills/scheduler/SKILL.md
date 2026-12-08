---
name: symfony-scheduler
description: Schedule recurring Symfony tasks with #[AsSchedule], locking, and injectable clocks. Use when adding cron-style work or time-dependent logic.
---

# Symfony scheduler

## When to use this skill

Use this skill when adding recurring jobs, replacing cron entries, or making time-dependent code testable.

## Rules

- Use `#[AsSchedule]` with `RecurringMessage` and a cron or interval trigger declared in code, not in crontab. Keep schedules reviewable in the repository.
- Ensure single execution across instances with a cache lock or a database advisory lock inside the handler.
- Send scheduled work through Messenger when it can be slow; the scheduler should trigger, not execute long tasks.
- Inject `ClockInterface` instead of calling `new \DateTimeImmutable()`, `time()`, or `date()`. Tests use `MockClock`.
- Store and compare times in UTC; convert for display only.
- Give every scheduled task an idempotency guard: a run marker, an entity state check, or a unique job key.
- Monitor missed runs and failures; a silent scheduler is a production incident waiting to happen.

## Schedule

```php
namespace App\Scheduler;

use App\Message\SendDailyDigest;
use Symfony\Component\Scheduler\Attribute\AsSchedule;
use Symfony\Component\Scheduler\RecurringMessage;
use Symfony\Component\Scheduler\Schedule;
use Symfony\Component\Scheduler\ScheduleProviderInterface;

#[AsSchedule('main')]
final class MainSchedule implements ScheduleProviderInterface
{
    public function getSchedule(): Schedule
    {
        return (new Schedule())->add(
            RecurringMessage::every('1 day', new SendDailyDigest(), from: '03:00'),
            RecurringMessage::every('5 minutes', new SyncInventory()),
        );
    }
}
```

```bash
php bin/console messenger:consume scheduler_main --time-limit=3600
```

## Clock

```php
final class SubscriptionExpiry
{
    public function __construct(private ClockInterface $clock) {}

    public function isExpired(Subscription $subscription): bool
    {
        return $subscription->expiresAt <= $this->clock->now();
    }
}
```

## Gotchas

- The scheduler needs a worker consuming the scheduler transport; an idle `messenger:consume` on the wrong transport never fires.
- Multiple app instances each run the schedule unless a lock guards the work. `RecurringMessage` triggers, it does not elect a leader.
- `every('1 day', from: '03:00')` uses the application timezone; state the timezone explicitly when it matters.
- Calling `time()` directly makes tests flaky across midnight and DST. Inject the clock.
- Long tasks inside the schedule block subsequent trigger evaluation for that worker; dispatch messages instead.

## Review checklist

- Is the schedule declared in code and versioned?
- Is single execution guaranteed across instances?
- Is slow work delegated to Messenger?
- Is time read through the injected clock in UTC?
- Are missed and failed runs observable?
