---
name: react-data-fetching
description: Fetch and cache server data in React with TanStack Query, using stable query keys, mutations with invalidation, and Suspense boundaries. Use when adding API reads or writes, fixing loading states, or replacing fetch calls in effects.
---

# React data fetching

## When to use this skill

Use this skill when adding server data to a component, changing caching behavior, wiring mutations, or removing `useEffect` fetches.

## Rules

- Server state belongs to TanStack Query, not Zustand or component state. Do not copy query results into another store.
- Never fetch in `useEffect` for data a component renders. A query owns the request, cache, retries, and freshness.
- Query keys are arrays that describe everything the request depends on: `['orders', { status, page }]`.
- Keep `staleTime` explicit per query. Defaults of `0` refetch on every mount and hide real caching problems.
- Invalidate or update caches after mutations instead of refetching everything.
- Use `useSuspenseQuery` with a route-level `errorElement` and `Suspense` fallback when the page can render as a whole.
- Close over one API module per resource. Components should not build URLs.

## Query

```tsx
import { useQuery } from '@tanstack/react-query';
import { listOrders } from '../api/orders';

export function OrderList({ status }: { status: OrderStatus }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['orders', { status }],
    queryFn: () => listOrders({ status }),
    staleTime: 30_000,
  });

  if (isPending) return <ListSkeleton />;
  if (isError) return <ErrorPanel onRetry={() => refetch()} />;

  return <OrdersTable orders={data.items} />;
}
```

## Mutation with invalidation

```tsx
import { useMutation, useQueryClient } from '@tanstack/react-query';

export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createOrder,
    onSuccess: (order) => {
      queryClient.setQueryData(['order', order.id], order);
      return queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}
```

For optimistic updates, snapshot the affected keys in `onMutate`, update them, and restore the snapshot in `onError`.

## Suspense and parallel reads

```tsx
const [customer, orders] = useSuspenseQueries({
  queries: [
    { queryKey: ['customer', id], queryFn: () => getCustomer(id) },
    { queryKey: ['orders', { customerId: id }], queryFn: () => listOrders({ customerId: id }) },
  ],
});
```

`useSuspenseQueries` runs the queries in parallel. A parent `Suspense` and error boundary handle both.

## Gotchas

- A key that omits a filter value returns stale rows for the wrong filter. Include every input in the key.
- `enabled: false` is for dependent queries. Do not use it to "pause" a query that should already be running.
- Mutating cached data without invalidation leaves lists wrong after server-side changes.
- React 19 StrictMode runs effects twice in development; queries tolerate it, hand-written effect fetches do not.
- Hydration: only pass dehydrated state for the data the first render actually needs.

## Review checklist

- Does every query have a key that names its resource and inputs?
- Is `staleTime` set on purpose?
- Do mutations update or invalidate every affected key?
- Are loading, empty, and error states all rendered?
- Is there any `fetch` left inside `useEffect`?
