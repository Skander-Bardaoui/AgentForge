---
name: angular-testing
description: Test Angular standalone components, services, guards, and HTTP contracts with TestBed, HttpTestingController, and focused fixtures.
---

# Angular testing

## When to use this skill

Use this skill when adding Angular unit tests, testing routes or interceptors, or replacing fragile component tests.

## Commands

```bash
ng test --watch=false
ng test --watch=false --include='**/orders*.spec.ts'
ng build
```

The default Angular CLI workspace uses Jasmine and Karma. If the workspace opts into the experimental Vitest builder, keep the same behavior-first testing approach and update commands accordingly.

## Component test example

```typescript
describe('OrderCard', () => {
  it('emits the order id when selected', async () => {
    await TestBed.configureTestingModule({
      imports: [OrderCard],
    }).compileComponents();

    const fixture = TestBed.createComponent(OrderCard);
    fixture.componentRef.setInput('order', {
      id: 'order-1',
      status: 'open',
      total: 42,
    });

    const emitted: string[] = [];
    fixture.componentInstance.selected.subscribe((id) => emitted.push(id));
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();

    expect(emitted).toEqual(['order-1']);
  });
});
```

Prefer DOM queries that reflect user behavior. Use `By.css` with stable selectors or query by role through Testing Library for Angular when the project includes it.

## HTTP service test

```typescript
describe('OrdersService', () => {
  let service: OrdersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(OrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads orders', () => {
    service.list().subscribe((orders) => {
      expect(orders).toEqual([{ id: 'order-1', status: 'open', total: 42 }]);
    });

    const request = http.expectOne('/api/orders');
    expect(request.request.method).toBe('GET');
    request.flush([{ id: 'order-1', status: 'open', total: 42 }]);
  });
});
```

`HttpTestingController.verify()` ensures no unexpected or outstanding requests remain.

## Route and guard tests

```typescript
it('redirects unauthenticated users', () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { isAuthenticated: () => false } },
    ],
  });

  const result = TestBed.runInInjectionContext(() =>
    authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );

  expect(result).toBeInstanceOf(UrlTree);
});
```

Use `RouterTestingHarness` when testing navigation behavior instead of constructing router internals.

## What to test

- Component inputs, outputs, and conditional rendering.
- Form validation and error messages.
- Services with `HttpTestingController`.
- Functional guards and interceptors.
- Signal-derived state and its transitions.
- Route navigation and lazy-loaded pages where practical.
- Error and empty states, not only the happy path.

## Rules

- Use `TestBed` with standalone `imports`.
- Use signal inputs through `componentRef.setInput`.
- Call `fixture.detectChanges()` after changing inputs.
- Use `fixture.whenStable()` for async rendering.
- Verify HTTP requests and provide a response in every test.
- Keep factories explicit; do not reuse mutable object graphs.
- Use `CYPRESS` or Playwright separately for true end-to-end flows.

## Avoid

- Relying on `setTimeout` to wait for rendering.
- Testing private methods.
- Providing real HTTP clients to unit tests.
- Snapshotting entire component DOM.
- Asserting on internal Angular implementation details.
- Manual subscriptions that leak between tests.
- Claiming tests pass without running the workspace configuration.
