---
name: react-testing
description: Test React applications with Vitest, Testing Library, user events, and MSW while asserting user-visible behavior.
---

# React testing

## When to use this skill

Use this skill when adding tests to a React feature, replacing fragile implementation tests, or setting up browser-like test infrastructure.

## Setup

```typescript
// vitest.config.ts
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    clearMocks: true,
  },
});
```

```typescript
// src/test/setup.ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);
```

Use `userEvent`, not `fireEvent`, for interactions that emulate a user.

## Behavior test example

```tsx
it('submits a valid order', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();

  render(<OrderForm onSubmit={onSubmit} />);

  await user.type(screen.getByLabelText(/customer/i), 'Ada Lovelace');
  await user.click(screen.getByRole('button', { name: /create order/i }));

  expect(onSubmit).toHaveBeenCalledWith({ customer: 'Ada Lovelace' });
});
```

## Network boundary with MSW

```typescript
const server = setupServer(
  http.get('/api/orders', () => HttpResponse.json([{ id: 'order-1', status: 'open', total: 42 }])),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

```tsx
it('renders orders returned by the API', async () => {
  render(<OrderListPage />);

  expect(await screen.findByText(/open/i)).toBeInTheDocument();
});
```

Mock HTTP at the boundary rather than every custom hook. Tests then cover the hook, request parsing, and rendering together.

## What to test

- The primary user flow for each page.
- Loading, error, empty, and success states.
- Form validation and accessible error messages.
- Keyboard interaction and focus behavior.
- Authorization-driven rendering, while remembering the server enforces access.
- Route-level behavior such as redirects and not-found pages.

## Query guidance

- Prefer `getByRole`, `getByLabelText`, and `getByText`.
- Use `findBy*` for asynchronous appearance.
- Use `queryBy*` only when asserting absence.
- Add `data-testid` sparingly, when no semantic query is practical.
- Assert what the user sees, not internal state or hook call counts.

## Rules

- Keep one behavior per test.
- Use factories and explicit props instead of giant fixtures.
- Reset mocks and network handlers between tests.
- Avoid arbitrary timers; use fake timers only when the behavior depends on time.
- Assert accessibility attributes when they carry behavior: `aria-expanded`, `aria-invalid`, and live regions.
- Run tests with the same strict TypeScript settings as the app.

## Avoid

- Snapshot tests as the primary assertion.
- Testing component internals through shallow rendering.
- Mocking the component under test.
- `act` warnings hidden with arbitrary waits.
- Global test state that leaks between files.
- Assertions on CSS class names.
- Claiming a `test` script exists before adding the toolchain.
