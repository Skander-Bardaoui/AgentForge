---
name: react-state-management
description: Choose local state, Zustand stores, or server-state libraries deliberately and avoid duplicated or over-globalized React state.
---

# React state management

## When to use this skill

Use this skill when deciding where React state should live, adding Zustand, fixing stale selectors, or separating server data from client state.

## Decision guide

| State kind                                    | Default choice                                     |
| --------------------------------------------- | -------------------------------------------------- |
| Input values, open/closed UI, hover           | `useState` in the closest component                |
| Related transitions in one component          | `useReducer`                                       |
| Shared client state across distant components | Zustand store                                      |
| Server data, caching, retries, invalidation   | TanStack Query or the project's server-state layer |
| URL-addressable filters and tabs              | Router search params                               |
| Form state with validation                    | Local form state or a form library                 |

Do not move state upward until two consumers genuinely need it. Do not keep a second copy of server data in a global store.

## Local state first

```tsx
function OrderFilters({ onChange }: { onChange: (status: string) => void }) {
  const [status, setStatus] = useState('open');

  return (
    <label>
      Status
      <select
        value={status}
        onChange={(event) => {
          setStatus(event.currentTarget.value);
          onChange(event.currentTarget.value);
        }}
      >
        <option value="open">Open</option>
        <option value="paid">Paid</option>
      </select>
    </label>
  );
}
```

If the filter must survive navigation and be shareable, put it in the URL instead of a global store.

## Zustand for shared client state

```typescript
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

interface CartLine {
  productId: string;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  add: (productId: string) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>()((set) => ({
  lines: [],
  add: (productId) =>
    set((state) => {
      const existing = state.lines.find((line) => line.productId === productId);

      if (existing) {
        return {
          lines: state.lines.map((line) =>
            line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
          ),
        };
      }

      return { lines: [...state.lines, { productId, quantity: 1 }] };
    }),
  clear: () => set({ lines: [] }),
}));
```

```tsx
function CartBadge() {
  const count = useCartStore((state) =>
    state.lines.reduce((total, line) => total + line.quantity, 0),
  );

  return <span>{count}</span>;
}

function CartLineList() {
  const lines = useCartStore(useShallow((state) => state.lines));
  return (
    <ul>
      {lines.map((line) => (
        <li key={line.productId}>{line.quantity}</li>
      ))}
    </ul>
  );
}
```

Rules for Zustand:

- Select only the slice a component needs.
- Use `useShallow` when a selector returns a new object or array.
- Keep actions in the store and state updates immutable.
- Do not store derived state that can be computed from source state.
- Keep stores feature-scoped; one giant store recreates the problems of global state.
- Persist only stable, non-sensitive values with an explicit version and migration.

## Server state

When using TanStack Query:

```typescript
export function useOrders() {
  return useQuery({
    queryKey: ['orders'],
    queryFn: ({ signal }) => fetchOrders(signal),
    staleTime: 30_000,
  });
}
```

- Query keys must include every variable that changes the result.
- Invalidate queries after mutations rather than copying cached data into a store.
- Let the library own loading, retry, and cache state.
- Use optimistic updates only when rollback behavior is tested.

## Review checklist

- Can the state live in the component that reads it?
- Is URL state used for navigation-addressable filters?
- Is server data owned by one cache rather than duplicated?
- Do Zustand selectors avoid unnecessary re-renders?
- Are persisted stores versioned and free of secrets?
- Are loading, error, and empty states explicit?

## Avoid

- Global state for form inputs or transient UI.
- Mirroring props into state.
- Storing server responses in Zustand "for convenience".
- Selectors that return new arrays without shallow comparison.
- Mutating Zustand state directly.
- Multiple stores owning the same domain data.
- Persisting tokens or personal data without a threat model.
