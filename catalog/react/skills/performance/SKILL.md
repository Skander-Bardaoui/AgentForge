---
name: react-performance
description: Diagnose and fix React rendering and bundle performance with the React Compiler, transitions, lazy routes, and profiler evidence. Use when UI feels slow, components re-render excessively, or bundles grow.
---

# React performance

## When to use this skill

Use this skill when a page renders slowly, typing lags, lists re-render, or bundle size regresses. Measure before changing code.

## Rules

- Start from evidence: React DevTools Profiler sessions, the Performance panel, or React 19 Performance Tracks. Name the component and interaction that is slow.
- Do not add `memo`, `useMemo`, or `useCallback` by default. React Compiler 1.0, included in the React 19 toolchain, memoizes automatically. Hand-written memoization stays only where it is proven necessary.
- Fix Rules of React violations instead of hiding them: no mutation of props or state during render, no side effects in render, stable component identity.
- Split expensive updates away from typing with `useDeferredValue` for derived filtering or `startTransition` for non-urgent state changes.
- Lazy-load route-level modules. Splitting leaf components usually adds waterfalls without reducing the initial route payload.
- Keep state as local as possible; a state update re-renders its owner and every child that has not opted out.
- Use `<Activity>` to hide and restore UI subtrees without losing state, instead of unmounting them.

## Deferred filtering

```tsx
function OrderSearch({ orders }: { orders: Order[] }) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const visible = useMemo(
    () => orders.filter((order) => order.customer.includes(deferredQuery)),
    [orders, deferredQuery],
  );

  return (
    <>
      <input value={query} onChange={(event) => setQuery(event.target.value)} />
      <OrdersTable orders={visible} isStale={query !== deferredQuery} />
    </>
  );
}
```

## Non-urgent navigation

```tsx
const [isPending, startTransition] = useTransition();

function selectTab(tab: Tab) {
  startTransition(() => {
    setActiveTab(tab);
  });
}
```

## Lists

- Give rows stable keys from data, never array indexes for reorderable lists.
- Virtualize lists beyond a few hundred visible rows instead of rendering everything.
- Pass primitives to row components where practical; stable props reduce reconciliation work.

## Bundle checks

```bash
npx vite build --mode production
npx vite-bundle-visualizer
```

Confirm large dependencies (charts, editors, date libraries) are route-split before reaching for manual memoization elsewhere.

## Gotchas

- Wrapping every callback in `useCallback` without a memoized child changes nothing; it only adds allocations.
- Context value changes re-render every consumer; memoize the provider value or split contexts by update frequency.
- `useEffect`-driven data updates cause render cascades. Move the work into query hooks or event handlers.
- StrictMode double renders in development are not a performance signal.
- A transition does not make an operation faster; it keeps urgent interactions responsive while it runs.

## Review checklist

- Is there profiler evidence for the change?
- Are compiler-generated optimizations left intact instead of duplicated manually?
- Are expensive lists virtualized or paginated?
- Do urgent inputs stay responsive during heavy updates?
- Did the bundle analysis confirm the claimed split?
