---
name: angular-http
description: Fetch and mutate data in Angular 20 with provideHttpClient, functional interceptors, httpResource, and signal conversion. Use when adding API calls, handling errors, or replacing manual subscribe handling.
---

# Angular HTTP

## When to use this skill

Use this skill when adding data fetching, writing interceptors, mapping API errors, or reviewing subscription handling.

## Rules

- Register `provideHttpClient()` once with `withFetch()` and functional interceptors. Do not import legacy `HttpClientModule`.
- Never call `subscribe()` in a component just to assign state. Use `httpResource`, `rxResource`, or `toSignal`.
- `httpResource` (experimental in Angular 20) is the default for signal-based reads: pass a request function, parse the response, and read `value`, `isLoading`, and `error`.
- Use `rxResource` when the source is already an Observable or a complex RxJS pipeline.
- Interceptors handle cross-cutting concerns: auth headers, correlation IDs, error normalization. Keep them small and ordered deliberately.
- Map transport errors to a typed app error before they reach the UI. Do not leak raw backend messages.
- Cancel or ignore stale responses with resource request functions or `switchMap`; never race subscriptions.

## Client setup

```ts
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';

export const appConfig = {
  providers: [
    provideHttpClient(
      withFetch(),
      withInterceptors([authInterceptor, errorInterceptor]),
    ),
  ],
};
```

```ts
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionService);
  const token = session.token();

  return next(
    token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request,
  );
};
```

## Resource read

```ts
import { Component, input, resource } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

@Component({ /* ... */ })
export class OrderDetailPage {
  readonly orderId = input.required<string>();
  private readonly http = inject(HttpClient);

  protected readonly order = resource({
    params: () => ({ id: this.orderId() }),
    loader: ({ params }) =>
      firstValueFrom(this.http.get<Order>(`/api/orders/${params.id}`)),
  });
}
```

The template reads `order.value()`, `order.isLoading()`, and `order.error()`. Changing `orderId` refetches automatically and ignores the previous response.

## One-shot conversion

```ts
import { toSignal } from '@angular/core/rxjs-interop';

protected readonly profile = toSignal(
  this.http.get<Profile>('/api/profile').pipe(catchError(() => of(null))),
  { initialValue: null },
);
```

## Gotchas

- `httpResource` and `resource` are experimental in Angular 20; keep their usage behind feature boundaries and avoid mixing them with manual subscribe state in one component.
- An interceptor that calls `inject()` in a nested function outside injection context fails. Capture services at the interceptor body.
- Catching errors and returning `of(null)` hides failures. Normalize the error and let the resource surface it.
- Cloning requests for auth is required; mutating the original has no effect.
- Tests need `provideHttpClientTesting()`; a real HTTP call in a unit test is a bug.

## Review checklist

- Is the client configured once with `withFetch()` and functional interceptors?
- Do reads use a resource or `toSignal` instead of manual subscribe?
- Are errors normalized before reaching components?
- Are stale responses ignored?
- Do tests use the HTTP testing backend?
