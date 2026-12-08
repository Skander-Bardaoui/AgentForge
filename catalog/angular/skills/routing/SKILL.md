---
name: angular-routing
description: Build Angular 20 standalone routes with lazy loading, functional guards, resolvers, and typed input binding. Use when adding routes, protecting pages, or passing route data into components.
---

# Angular routing

## When to use this skill

Use this skill when adding a route, lazy-loading a feature, guarding a page, or wiring route params into component inputs.

## Rules

- Use standalone components and `loadComponent` / `loadChildren`. Do not create `NgModule` route modules.
- Functional guards and resolvers use `inject()` inside the function; class guards are legacy for new code.
- Enable `withComponentInputBinding()` so route params, query params, and data bind directly to `input()` signals.
- Scope feature providers to the route with `providers` on the route record, not the root injector.
- Add a wildcard route with a real not-found component. Redirecting unknown paths to home hides broken links.
- Configure `withInMemoryScrolling` and a `TitleStrategy` once in `provideRouter`.
- Guards enforce navigation UX; the server still enforces authorization.

## Routes

```ts
// app/app.routes.ts
import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { SessionService } from './core/session.service';

const requireSession = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  return session.isAuthenticated() ? true : router.createUrlTree(['/login']);
};

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/dashboard.page').then((m) => m.DashboardPage) },
  {
    path: 'orders',
    canActivate: [requireSession],
    loadComponent: () => import('./features/orders/orders.page').then((m) => m.OrdersPage),
    providers: [],
    children: [
      {
        path: ':orderId',
        loadComponent: () =>
          import('./features/orders/order-detail.page').then((m) => m.OrderDetailPage),
        resolve: {
          order: (route: ActivatedRouteSnapshot) => {
            const orders = inject(OrdersService);
            return orders.get(route.paramMap.get('orderId')!);
          },
        },
      },
    ],
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found.page').then((m) => m.NotFoundPage),
  },
];
```

## Bootstrap

```ts
bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    provideHttpClient(withFetch()),
  ],
});
```

## Route inputs

```ts
import { Component, input } from '@angular/core';

@Component({ /* ... */ })
export class OrderDetailPage {
  readonly orderId = input.required<string>();
  readonly order = input.required<Order>();
}
```

## Gotchas

- A guard returning `false` on cold start leaves a blank page. Return a `UrlTree` redirect instead.
- `loadChildren` pointing at a standalone component lazily loads that component's routes; use `loadChildren` for route arrays and `loadComponent` for one page.
- Route-scoped providers create a new instance per route activation. Put app-wide state in `providedIn: 'root'` services.
- `withComponentInputBinding` requires inputs to exist; unbound params are silently dropped.
- Resolvers delay navigation. Do not resolve slow non-critical data; load it inside the page with a resource instead.

## Review checklist

- Are all routes lazy and standalone?
- Do guards and resolvers use `inject()`?
- Is there a wildcard route with a real page?
- Are route providers scoped deliberately?
- Do route params bind through inputs?
