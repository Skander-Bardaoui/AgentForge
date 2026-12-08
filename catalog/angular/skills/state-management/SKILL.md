---
name: angular-state-management
description: Manage Angular state with signals, RxJS, scoped services, and route providers instead of duplicated component state or premature global stores.
---

# Angular state management

## When to use this skill

Use this skill when deciding between component state, signals, services, and NgRx, or when fixing duplicated, stale, or over-globalized Angular state.

## Decision guide

| State kind                                                 | Default choice                              |
| ---------------------------------------------------------- | ------------------------------------------- |
| Local UI state                                             | Component signal                            |
| Derived values                                             | `computed`                                  |
| Feature state shared by a route tree                       | Route-scoped service with signals           |
| Server data and caching                                    | HTTP service plus signals, or a query cache |
| Event streams, cancellation, websockets                    | RxJS                                        |
| Complex cross-feature transitions with strict auditability | NgRx or another documented store            |

Do not add a global store until feature-scoped state has proven insufficient.

## Signal store example

```typescript
export interface CartLine {
  productId: string;
  quantity: number;
}

@Injectable()
export class CartStore {
  private readonly linesState = signal<CartLine[]>([]);

  readonly lines = this.linesState.asReadonly();
  readonly count = computed(() =>
    this.linesState().reduce((total, line) => total + line.quantity, 0),
  );

  add(productId: string): void {
    this.linesState.update((lines) => {
      const existing = lines.find((line) => line.productId === productId);

      if (!existing) {
        return [...lines, { productId, quantity: 1 }];
      }

      return lines.map((line) =>
        line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
      );
    });
  }

  clear(): void {
    this.linesState.set([]);
  }
}
```

Provide a feature-scoped store at the route that owns it:

```typescript
{
  path: 'cart',
  loadComponent: () => import('./cart.page').then((m) => m.CartPage),
  providers: [CartStore],
}
```

The store is discarded when the route is destroyed. Use `providedIn: 'root'` only for state that must live for the whole application.

## Component usage

```typescript
@Component({
  selector: 'app-cart-badge',
  standalone: true,
  template: `<span>{{ store.count() }}</span>`,
})
export class CartBadge {
  readonly store = inject(CartStore);
}
```

Read signals directly in templates. Do not copy signal values into component fields with effects.

## RxJS boundaries

Use RxJS for streams that need operators, cancellation, scheduling, or composition.

```typescript
readonly results = toSignal(
  this.query.valueChanges.pipe(
    debounceTime(250),
    distinctUntilChanged(),
    switchMap((query) => this.catalog.search(query)),
    catchError(() => of([])),
  ),
  { initialValue: [] },
);
```

For imperative subscriptions in components, use `takeUntilDestroyed()`:

```typescript
this.events.pipe(takeUntilDestroyed()).subscribe((event) => this.handle(event));
```

Prefer the `async` pipe or `toSignal` when the template only needs rendered values.

## Effects

Use `effect()` for side effects that must react to signal changes, such as logging or synchronizing a non-Angular API. Do not use effects to derive state.

```typescript
readonly total = computed(() => this.lines().reduce((sum, line) => sum + line.price, 0));
// Do not write total into another signal from an effect.
```

## Server state

- Keep the HTTP service as the transport boundary.
- Expose feature state through signals or a query cache.
- Invalidate or refetch after mutations.
- Do not duplicate the same entity in a route store, a root store, and a component.
- Keep optimistic updates only where rollback behavior is tested.

## Review checklist

- Can the state live in a component signal instead?
- Is derived state computed rather than stored?
- Is the store scoped to the shortest useful lifetime?
- Are RxJS subscriptions cleaned up?
- Is server data owned by one layer?
- Are effects limited to true side effects?

## Avoid

- Global stores for one route's UI state.
- Mirroring `@Input` values into signals with effects.
- Manual subscriptions without `takeUntilDestroyed`.
- Selecting and storing copies of derived arrays.
- Introducing NgRx for a small feature without a documented need.
- Mutable shared objects that bypass signal updates.
