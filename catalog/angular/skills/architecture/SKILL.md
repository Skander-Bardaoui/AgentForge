---
name: angular-architecture
description: Structure Angular applications with standalone components, feature routes, scoped providers, and services that separate view and transport concerns.
---

# Angular architecture

## When to use this skill

Use this skill when creating an Angular workspace, adding a feature, deciding where providers belong, or reviewing component and route boundaries.

## Feature layout

```text
src/app/
  app.config.ts
  app.routes.ts
  core/
    auth/
    http/
  features/
    orders/
      order.routes.ts
      order-list.page.ts
      order-detail.page.ts
      orders.service.ts
      order.models.ts
  shared/
    ui/
    pipes/
```

`core` owns application-wide services and configuration. `shared` owns reusable presentation that has no feature dependency. Features do not import from each other's internal files; expose a narrow public API when reuse is real.

## Standalone component example

```typescript
@Component({
  selector: 'app-order-list',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  template: `
    @if (orders().length === 0) {
      <p>No orders yet</p>
    } @else {
      <ul>
        @for (order of orders(); track order.id) {
          <li>
            <a [routerLink]="['/orders', order.id]">{{ order.status }}</a>
            {{ order.total | currency }}
          </li>
        }
      </ul>
    }
  `,
})
export class OrderListPage {
  private readonly ordersService = inject(OrdersService);
  readonly orders = toSignal(this.ordersService.list(), { initialValue: [] });
}
```

Do not list an `NgModule` in `imports`; import the standalone components, directives, and pipes the template actually uses.

## Routes

```typescript
export const routes: Routes = [
  {
    path: 'orders',
    loadComponent: () => import('./features/orders/order-list.page').then((m) => m.OrderListPage),
  },
  {
    path: 'orders/:id',
    loadComponent: () =>
      import('./features/orders/order-detail.page').then((m) => m.OrderDetailPage),
  },
];
```

```typescript
bootstrapApplication(AppComponent, {
  providers: [provideRouter(routes), provideHttpClient(withInterceptors([authInterceptor]))],
});
```

Lazy-load feature routes. Keep shell layout, global navigation, and application providers in the root configuration.

## Services

```typescript
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);

  list(): Observable<OrderSummary[]> {
    return this.http.get<OrderSummary[]>('/api/orders');
  }

  get(id: string): Observable<OrderDetail> {
    return this.http.get<OrderDetail>(`/api/orders/${encodeURIComponent(id)}`);
  }
}
```

Services own HTTP details. Components coordinate view state and call services. Do not build URLs or parse transport envelopes in templates.

## Dependency injection

- Use `inject()` in field initializers.
- Prefer `providedIn: 'root'` for stateless services.
- Provide stateful feature services at the route level so state is discarded when the feature unmounts.
- Use injection tokens for configuration contracts.
- Do not inject a component into a service to reach its state.

## Component contracts

```typescript
@Component({
  selector: 'app-order-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article>
      <h3>{{ order().status }}</h3>
      <button type="button" (click)="selected.emit(order().id)">View</button>
    </article>
  `,
})
export class OrderCard {
  readonly order = input.required<OrderSummary>();
  readonly selected = output<string>();
}
```

Use signal inputs and outputs for new components when the workspace supports them. Keep leaf components free of routing and data fetching.

## Review checklist

- Are features lazy-loaded and independently owned?
- Are components standalone and importing only what they use?
- Are HTTP details confined to services?
- Are stateful providers scoped to the feature route?
- Does the root config contain only application-wide providers?
- Are feature dependencies explicit and acyclic?

## Avoid

- New `NgModule` features when standalone APIs are available.
- Feature imports that reach into another feature's private files.
- Business logic in templates.
- Manual DOM manipulation when bindings, signals, or router APIs suffice.
- One root provider holding all feature state.
- Barrel files that create circular imports across features.
