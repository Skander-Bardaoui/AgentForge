---
name: django-celery
description: Run Django background work with Celery tasks that are idempotent, committed, retried, and observable. Use when adding asynchronous jobs or scheduled tasks.
---

# Django Celery

## When to use this skill

Use this skill when moving slow work out of requests, adding retries, or operating scheduled tasks.

## Rules

- Define tasks in `tasks.py` per app, named with a stable prefix, and keep them thin: validate arguments, load data, delegate to a service.
- Pass ids, not model instances. A task may run minutes later after the row changed or was deleted.
- Dispatch after commit with `transaction.on_commit(lambda: task.delay(...))`, or use the task's `after_commit` behavior where configured. Never enqueue inside a transaction that can roll back.
- Make every task idempotent with a business key or state check; at-least-once delivery is the contract.
- Use `autoretry_for` with `retry_backoff`, `retry_jitter`, and `max_retries`. Catch only retryable exceptions.
- Configure `acks_late=True` for long tasks so a crashed worker redelivers them, and align the visibility timeout with task duration.
- Route tasks to queues by resource profile and run workers per queue with sensible concurrency.
- Schedule periodic work with beat and a single beat instance, or a distributed scheduler.
- Monitor with Flower or event export; alert on queue depth and failures.

## Task

```python
# orders/tasks.py
from celery import shared_task
from django.db import transaction
from django.utils import timezone


@shared_task(
    name="orders.send_confirmation",
    autoretry_for=(EmailDeliveryError,),
    retry_backoff=True,
    retry_jitter=True,
    max_retries=5,
    acks_late=True,
)
def send_confirmation(order_id: str) -> None:
    order = Order.objects.select_related("customer").filter(pk=order_id).first()

    if order is None or order.confirmation_sent_at is not None:
        return

    send_order_confirmation(order)

    with transaction.atomic():
        Order.objects.filter(pk=order.pk, confirmation_sent_at__isnull=True).update(
            confirmation_sent_at=timezone.now()
        )
```

## Dispatch after commit

```python
with transaction.atomic():
    order = orders_service.place(user, payload)
    transaction.on_commit(lambda: send_confirmation.delay(str(order.pk)))
```

## Configuration

```python
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_TASK_ROUTES = {"orders.*": {"queue": "orders"}}
```

## Gotchas

- Dispatching inside `transaction.atomic()` without `on_commit` can enqueue work for rolled-back data.
- Retrying a task that already sent an email causes duplicates; the state check must be atomic.
- `acks_late` with a task longer than the broker's visibility timeout runs twice. Raise the timeout or split the task.
- Beat is not coordinated between instances; two beat processes double-schedule everything.
- Serializing model instances through the broker breaks on schema changes. Ids only.

## Review checklist

- Are slow operations in Celery?
- Are dispatches after commit?
- Are tasks idempotent and retry-bounded?
- Are acknowledgments and timeouts aligned with task duration?
- Are queues, workers, and beat monitored?

## Note on Django 6.0

Django 6.0 introduces a built-in `django.tasks` framework, but it is not a full broker-backed worker. Celery remains the production answer for Django 5.2 projects.
