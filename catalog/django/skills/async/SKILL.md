---
name: django-async
description: Use Django async views and ASGI safely, wrapping sync ORM work and deciding when async is worth it. Use when adding async endpoints, deploying ASGI, or debugging async ORM errors.
---

# Django async views and ASGI

## When to use this skill

Use this skill when adding an async view, deploying under ASGI, or calling the ORM from async code.

## Rules

- Async views help when the view awaits I/O (HTTP calls, streaming, websockets). CPU-bound or pure-database views gain little and can lose throughput.
- Django's standard ORM is synchronous. Call it through `sync_to_async(..., thread_sensitive=True)` or the `a*` async methods where available.
- Never call blocking ORM or blocking drivers directly inside an async context; it blocks the event loop and serializes the worker.
- Use `acreate`, `aget`, and async queryset methods or `afilter` where supported, but verify the version and backend support.
- Middleware and auth that are synchronous erase async benefits by wrapping every request. Prefer async-capable middleware on hot paths.
- Configure connection limits and pooling for ASGI deployment; each worker still opens its own database connections.
- Use `StreamingHttpResponse` for large responses that should not be buffered.
- Add Channels only when websockets or long-lived connections are a real requirement.

## Async view with sync ORM

```python
from asgiref.sync import sync_to_async
from django.http import JsonResponse


async def order_detail(request, order_id: str):
    order = await sync_to_async(Order.objects.select_related("customer").get)(pk=order_id)

    return JsonResponse(
        {
            "id": str(order.id),
            "customer": order.customer.name,
            "status": order.status,
        }
    )
```

`thread_sensitive=True` runs the call in a thread that can safely reuse connections. Batched calls should share one `sync_to_async` wrapper when they belong to the same unit of work.

## Streaming

```python
from django.http import StreamingHttpResponse


def export_rows(request):
    def rows():
        for line in OrderLine.objects.iterator(chunk_size=500):
            yield f"{line.order_id},{line.product_id},{line.quantity}\n"

    return StreamingHttpResponse(rows(), content_type="text/csv")
```

The generator still runs synchronously; wrap in `sync_to_async` only when the surrounding view is async.

## Gotchas

- `async def` view that calls the ORM directly raises `SynchronousOnlyOperation`. Do not silence it with `DJANGO_ALLOW_ASYNC_UNSAFE`.
- Each `sync_to_async` call hops threads; many small calls are slower than one batched call.
- Transactions do not span `sync_to_async` boundaries reliably. Keep transactional work in one synchronous unit.
- Async middleware must be registered deliberately in ASGI; mixed sync middleware wraps the whole stack in a thread pool.
- Connection pooling is not built in; use a pooler or an ASGI-aware backend for high concurrency.

## Review checklist

- Does the view actually await I/O?
- Is all ORM access wrapped or async-safe?
- Are transactions contained in one synchronous unit?
- Is middleware async-capable on hot paths?
- Are connections pooled for ASGI concurrency?
