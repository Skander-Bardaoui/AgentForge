# Angular context

## Stack

- Angular 20 with TypeScript, the Angular CLI, and npm.
- Standalone components, functional route configuration, dependency injection with `inject()`, and signals for local and feature state.
- RxJS remains the right tool for event streams, cancellation, and complex async composition.
- Angular Router with lazy `loadComponent` and `loadChildren` boundaries.
- Jasmine and Karma are the default CLI test setup unless the workspace opts into the experimental Vitest builder.

## Commands

```bash
npm install
ng serve
ng build
ng test --watch=false
ng lint
```

The catalog scaffold creates a strict workspace with routing, CSS, npm, and no initial Git repository. Use `npx ng` when the CLI is not installed globally.

## Architecture

- Organize by feature under `src/app/features/<feature>`; keep shell layout, global routes, and cross-cutting providers in `src/app/core`.
- Use standalone components by default and import only the directives, pipes, and components each template needs.
- Keep HTTP access in injectable services. Components coordinate view state and call feature services; they do not build URLs or parse transport payloads.
- Use functional guards and interceptors for authentication, correlation IDs, and error normalization.
- Lazy-load feature routes to keep the initial bundle small.
- Use signals for state that is read by templates and derived with `computed`. Use RxJS for streams such as websockets, debounced search, and complex cancellation.
- Scope providers to a route when state should not live for the entire application.

## Conventions

- Use `inject()` in field initializers for concise constructor injection.
- Prefer `input()`, `output()`, and `model()` signal APIs for new component contracts when the Angular version supports them.
- Keep templates declarative. Move branching business rules into the component class or derived signals.
- Use `OnPush` change detection for components that do not need default checking.
- Use typed reactive forms for non-trivial forms and show validation messages tied to control state.
- Return typed observables from services and normalize errors at the feature boundary.
- Configure `provideHttpClient(withInterceptors(...))` in application configuration rather than relying on legacy modules.
- Document route structure, state ownership, and test commands in the project's `AGENTS.md`.

## Testing

- Use `TestBed` with standalone component imports and `HttpTestingController` for HTTP contracts.
- Test user-visible behavior through the DOM; assert emitted outputs and rendered text.
- Use `fakeAsync` or `waitForAsync` carefully, and prefer `fixture.whenStable()` where appropriate.
- Test guards, interceptors, and reducers/services directly when they contain logic.
- Keep test data factories small and explicit.
- Run the production build in CI in addition to unit tests.

## Things to avoid

- New `NgModule`-based features when standalone APIs are available.
- Business logic in templates or direct DOM queries from components.
- Manual subscriptions in components without cleanup; prefer the `async` pipe or `takeUntilDestroyed`.
- Duplicating the same state in a component, a service, and a store.
- `bypassSecurityTrust*` calls without a narrowly scoped, documented reason.
- Deeply nested shared modules that force unrelated features to depend on each other.
- Assuming a global Angular CLI or Node version; pin the workspace toolchain.
