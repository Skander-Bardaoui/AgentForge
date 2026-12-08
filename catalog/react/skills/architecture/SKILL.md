---
name: react-architecture
description: Structure React applications by feature, keep components presentational, and coordinate remote data and routing without hidden global state.
---

# React architecture

## When to use this skill

Use this skill when starting a React application, adding a feature, splitting components, or deciding where data fetching and routing belong.

## Feature layout

```text
src/
  app/
    App.tsx
    routes.tsx
  components/
    Button.tsx
    EmptyState.tsx
  features/
    orders/
      api.ts
      OrderListPage.tsx
      OrderDetailPage.tsx
      useOrders.ts
      types.ts
  lib/
    http.ts
    format.ts
```

A feature owns its pages, feature components, hooks, API functions, and types. Shared UI is promoted to `components` only when multiple features use it. Shared utilities stay small and generic.

## Data flow

- Route components compose a page from feature hooks and shared UI.
- Feature hooks coordinate loading, errors, and server data.
- API functions return typed domain models and throw typed errors.
- Presentational components receive values and callbacks; they do not fetch or navigate implicitly.
- Use a server-state library such as TanStack Query when caching, retries, invalidation, and background refresh are needed.
- Keep client-only state local unless several distant components must share it.

## Example feature API

```typescript
export interface OrderSummary {
  id: string;
  status: 'open' | 'paid' | 'cancelled';
  total: number;
}

export async function fetchOrders(signal?: AbortSignal): Promise<OrderSummary[]> {
  const response = await fetch('/api/orders', { signal });

  if (!response.ok) {
    throw new Error(`Unable to load orders (${response.status}).`);
  }

  return (await response.json()) as OrderSummary[];
}
```

## Example page

```tsx
export function OrderListPage() {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ready'; orders: OrderSummary[] }
  >({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    fetchOrders(controller.signal)
      .then((orders) => setState({ status: 'ready', orders }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'Unable to load orders.',
        });
      });

    return () => controller.abort();
  }, []);

  if (state.status === 'loading') return <p>Loading orders</p>;
  if (state.status === 'error') return <p role="alert">{state.message}</p>;
  if (state.orders.length === 0) return <EmptyState title="No orders yet" />;

  return (
    <ul>
      {state.orders.map((order) => (
        <li key={order.id}>{order.status}</li>
      ))}
    </ul>
  );
}
```

When the project adopts TanStack Query, replace this local request state with `useQuery` and keep the same feature boundary.

## Routing

- Use `createBrowserRouter` for web deployments with server fallback, or `createHashRouter` for Electron and `file://` delivery.
- Lazy-load large route branches with `React.lazy` or the router's lazy APIs.
- Keep route paths and navigation helpers close to the feature.
- Use route loaders only when data loading should block navigation; otherwise let the page show its own loading state.

## Component rules

1. One component should have one clear responsibility.
2. Prefer composition and `children` over boolean prop combinations.
3. Extract a component when the same interaction appears twice, not merely because JSX is long.
4. Keep hooks at the top level and obey the rules of hooks.
5. Use stable domain keys for lists.
6. Provide explicit loading, empty, error, and success states.
7. Keep accessibility in the component contract.

## Review checklist

- Is the code grouped by feature rather than by file type?
- Does the page coordinate data instead of a leaf component?
- Are API responses typed at the boundary?
- Are route-level views lazy-loaded?
- Is global state used only for genuinely shared client state?
- Are async effects cancelable?

## Avoid

- A global store for every value.
- Copying server responses into client stores.
- Effects that derive state already available during render.
- Index keys for reorderable lists.
- Components that both fetch data and implement reusable UI.
- Circular imports between features.
- Deep prop drilling through unrelated layers; use composition or a scoped context instead.
