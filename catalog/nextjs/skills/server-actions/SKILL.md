---
name: nextjs-server-actions
description: Implement Next.js Server Actions with schema validation, per-action authorization, action state, and optimistic forms. Use when mutating data from forms, adding submissions, or fixing action error handling.
---

# Next.js Server Actions

## When to use this skill

Use this skill when adding a mutation, handling a form submission, wiring optimistic UI, or reviewing action security.

## Rules

- Actions live in files or functions marked `'use server'`. Treat every action as a public HTTP endpoint: validate input and check authorization inside it.
- Never rely on `proxy.ts` for action protection. Proxy redirects are optimistic; the authoritative session check belongs in the action or a shared data-access layer.
- Validate raw `FormData` or arguments with a schema before touching the database. Return field errors, not thrown messages, for expected validation failures.
- Use `useActionState` for submit state and field errors, and `useFormStatus` for pending UI inside the form tree.
- Return `{ error }` for expected failures and let unexpected exceptions reach the error boundary.
- Call `revalidatePath` or `revalidateTag` after a successful write, or return fresh data for optimistic reconciliation.
- Keep actions thin: parse, authorize, call a service, revalidate, return a serializable result.

## Action

```ts
// app/orders/actions.ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { createOrder } from '@/lib/orders';

const inputSchema = z.object({
  customer: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(1).max(99),
});

export interface OrderState {
  error?: string;
  fields?: Record<string, string>;
}

export async function createOrderAction(
  _previous: OrderState,
  formData: FormData,
): Promise<OrderState> {
  const user = await requireUser();
  const parsed = inputSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return { error: 'Check the highlighted fields.', fields: parsed.error.flatten().fieldErrors };
  }

  await createOrder({ ...parsed.data, userId: user.id });
  revalidatePath('/orders');
  return {};
}
```

## Form

```tsx
'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { createOrderAction } from '../actions';

export function OrderForm() {
  const [state, action] = useActionState(createOrderAction, {});

  return (
    <form action={action}>
      <input name="customer" aria-invalid={Boolean(state.fields?.customer)} />
      <input name="quantity" type="number" min={1} max={99} />
      {state.error && <p role="alert">{state.error}</p>}
      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? 'Saving…' : 'Create order'}
    </button>
  );
}
```

## Optimistic updates

```tsx
const [optimisticOrders, addOptimisticOrder] = useOptimistic(orders, (current, order: Order) => [
  ...current,
  order,
]);
```

Call the optimistic update inside a transition, then run the action. The server result replaces the optimistic entry on revalidation.

## Gotchas

- `'use server'` must be the first statement in the file or function body. A directive after imports is ignored.
- Actions run on the server but are triggered from the client; non-serializable return values fail at runtime.
- Calling `redirect()` inside a `try/catch` swallows the redirect. Return normally and redirect outside the catch.
- Forms without actions depending on `onSubmit` lose progressive enhancement. Prefer the `action` prop.
- Never pass the session object into a client component to "trust" it client-side.

## Review checklist

- Is every action validating its own input?
- Is authorization checked inside the action and the data layer?
- Are expected errors returned as state instead of thrown?
- Do successful writes revalidate every affected path or tag?
- Does the form still work with JavaScript disabled where possible?
