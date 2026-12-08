---
name: nextjs-route-handlers
description: Build Next.js Route Handlers for webhooks, third-party APIs, and streaming responses with validated input and correct caching. Use when adding app route.ts endpoints or exposing server APIs.
---

# Next.js Route Handlers

## When to use this skill

Use this skill when adding an HTTP endpoint, receiving webhooks, streaming a response, or reviewing an existing `route.ts`.

## Rules

- Route Handlers live in `app/**/route.ts` and export named methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
- Use them for external consumers: webhooks, mobile clients, third-party integrations. Server-rendered pages should read data directly, not call their own API.
- Dynamic APIs are asynchronous: `await params`, `await cookies()`, `await headers()`.
- Validate bodies and query strings with a schema. Authenticate before parsing expensive payloads.
- Verify webhook signatures against the raw body before trusting any field.
- Return explicit status codes and JSON bodies. Do not throw for expected client errors.
- Route Handlers do not cache `GET` by default in Next.js 16. Opt into caching deliberately with `"use cache"` or HTTP headers.

## Webhook endpoint

```ts
// app/api/webhooks/payments/route.ts
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifySignature } from '@/lib/payments/signature';
import { markOrderPaid } from '@/lib/orders';

const eventSchema = z.object({
  type: z.literal('payment.succeeded'),
  data: z.object({ orderId: z.uuid() }),
});

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get('stripe-signature');

  if (!signature || !verifySignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });
  }

  const parsed = eventSchema.safeParse(JSON.parse(rawBody));

  if (!parsed.success) {
    return NextResponse.json({ error: 'Unsupported event.' }, { status: 400 });
  }

  await markOrderPaid(parsed.data.data.orderId);
  return NextResponse.json({ received: true });
}
```

## Dynamic segments

```ts
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const order = await getOrder(id);

  if (!order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  return NextResponse.json(order);
}
```

Wrap the `id` in a UUID schema or parse it explicitly; never pass raw URL segments into queries.

## Streaming

```ts
export async function GET() {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('connected\n'));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
```

## Gotchas

- Catching `JSON.parse` failures is required; malformed bodies otherwise return a 500 instead of a 400.
- `redirect()` and `notFound()` work in handlers, but returning a `Response` is clearer for API clients.
- Handlers that read cookies or headers cannot be statically cached; do not add cache directives that contradict that.
- Wildcard CORS answers are a common leak for handlers that expose user data. Restrict origins explicitly.
- Keep business logic in `lib/`; the handler should parse, authorize, delegate, and respond.

## Review checklist

- Is the method surface explicit, with 405 for unsupported methods?
- Are bodies and params validated before use?
- Are webhook signatures verified against raw bytes?
- Are status codes and error bodies consistent across endpoints?
- Is caching intentional for every `GET`?
