---
name: angular-ssr
description: Enable Angular 20 server-side rendering with hydration, incremental hydration, deferred views, and transfer state. Use when adding SSR, fixing hydration errors, or improving first paint.
---

# Angular SSR

## When to use this skill

Use this skill when adding server rendering, prerendering routes, or diagnosing hydration mismatches.

## Rules

- Add SSR with `@angular/ssr` and `provideServerRendering(withRoutes(...))` in the server config. Angular 20 generates an Express 5 server by default.
- Every browser-only access (`window`, `document`, `localStorage`) is guarded or moved into `afterNextRender`/`onMounted`-equivalent lifecycle hooks.
- Keep server and client render deterministic. `Date.now()`, `Math.random()`, locale differences, and time zones are common mismatch sources.
- Hydration is enabled by default with SSR. Do not call `provideClientHydration()` redundantly.
- Use `withIncrementalHydration()` and `@defer` triggers (`on viewport`, `on idle`, `on interaction`) to defer hydration of heavy below-the-fold content.
- Transfer state is enabled through HTTP transfer cache by default. Do not refetch data on the client that the server already resolved.
- Prerender static routes explicitly; do not prerender pages that depend on the request session.

## Server config

```ts
// app/app.config.server.ts
import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const serverConfig: ApplicationConfig = {
  providers: [provideServerRendering(withRoutes(serverRoutes))],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
```

```ts
// app/app.routes.server.ts
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'orders/:orderId', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Client },
];
```

## Deferred views

```html
@defer (on viewport) {
  <app-revenue-chart />
} @placeholder {
  <div class="chart-skeleton"></div>
}
```

## Browser-only work

```ts
import { afterNextRender } from '@angular/core';

constructor() {
  afterNextRender(() => {
    this.cartRestored = localStorage.getItem('cart') !== null;
  });
}
```

## Gotchas

- Random values or current time rendered during SSR differ on the client and break hydration. Compute them after hydration or pass stable values from the server.
- Direct `document` access in a shared component fails during prerender. Inject `DOCUMENT` and guard.
- Prerendering a route that reads cookies produces one cached page for every user. Mark such routes server-rendered.
- Deferring the LCP element delays the metric. Defer below-the-fold content only.
- Hydration errors often come from invalid HTML nesting (for example, a `<div>` inside `<p>`), which the parser rewrites differently per environment.

## Review checklist

- Are browser APIs guarded for server rendering?
- Is first render deterministic across server and client?
- Are render modes chosen per route?
- Are heavy sections incrementally hydrated?
- Do production builds prerender the expected routes without hydration warnings?
