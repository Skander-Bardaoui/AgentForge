---
name: nestjs-jobs-queues
description: Offload NestJS work with BullMQ queues, idempotent processors, retries, and graceful shutdown. Use when dispatching background jobs, scheduling tasks, or fixing lost or duplicated work.
---

# NestJS jobs and queues

## When to use this skill

Use this skill when a request does slow work inline, when adding retries or schedules, or when jobs duplicate or vanish.

## Rules

- Anything slower than a request budget (email, exports, webhooks, media) goes to a queue. Keep HTTP handlers fast.
- Register queues with `BullModule.forRoot` and `registerQueue` per queue name. Processors live in a separate module with its own provider scope.
- Make handlers idempotent. Use a business idempotency key and check the job's effect before repeating it.
- Enqueue after the database commit, never inside a transaction that can roll back; a committed row without its job is recoverable, a job without its row is not.
- Configure `attempts`, exponential `backoff`, `removeOnComplete`, and `removeOnFail` explicitly. Defaults accumulate jobs forever.
- Send exhausted jobs to a dead-letter queue or keep them for triage; do not silently drop failures.
- Dispatch job payloads as plain serializable DTOs. Pass ids, not entities.
- Run workers in a separate process from the API when a Redis-backed queue is used, and close queues and workers on `SIGTERM` so in-flight jobs finish.

## Setup

```ts
// src/queues/queues.module.ts
import { BullModule } from '@nestjs/bullmq';

@Module({
  imports: [
    BullModule.forRoot({
      connection: { url: process.env.REDIS_URL },
    }),
    BullModule.registerQueue({ name: 'emails' }),
  ],
})
export class QueuesModule {}
```

## Producer

```ts
@Injectable()
export class OrdersService {
  constructor(@InjectQueue('emails') private readonly emails: Queue) {}

  async create(input: CreateOrderInput): Promise<Order> {
    const order = await this.repository.save(input);
    await this.emails.add(
      'order-confirmation',
      { orderId: order.id },
      { attempts: 5, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: 1_000 },
    );
    return order;
  }
}
```

## Processor

```ts
@Processor('emails')
export class EmailProcessor extends WorkerHost {
  constructor(private readonly mailer: MailerService, private readonly orders: OrdersService) {
    super();
  }

  async process(job: Job<{ orderId: string }>): Promise<void> {
    const order = await this.orders.findForEmail(job.data.orderId);
    if (!order || order.confirmationSentAt) return;

    await this.mailer.sendOrderConfirmation(order);
    await this.orders.markConfirmationSent(order.id);
  }
}
```

## Shutdown

```ts
const app = await NestFactory.create(AppModule);

app.enableShutdownHooks();
```

BullMQ workers stop accepting new jobs on shutdown; the queue must not be force-closed before running jobs settle.

## Gotchas

- Dispatching inside `transaction()` can enqueue work whose row later rolls back. Use `afterCommit` hooks or enqueue after the transaction resolves.
- Job data is JSON. Dates, `BigInt`, and class instances arrive as plain values. Rehydrate explicitly.
- Retrying a non-idempotent handler sends duplicate emails or double charges.
- A stalled worker holds `active` jobs until the stalled interval reclaims them; monitor stalled counts.
- `removeOnComplete: false` (the default) grows Redis without bound.

## Review checklist

- Is slow work out of the request path?
- Is every processor safe to run twice?
- Are retries, backoff, and failure handling configured?
- Are jobs enqueued only after commit?
- Does shutdown drain workers cleanly?
