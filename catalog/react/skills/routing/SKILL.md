---
name: react-routing
description: Structure React Router data routes with loaders, actions, error boundaries, and URL search state. Use when adding routes, guards, pending UI, lazy route modules, or moving fetch logic out of components.
---

# React routing

## When to use this skill

Use this skill when adding a route, changing navigation, adding loader data, guarding a page, or fixing pending and error states.

## Rules

- Use the data router (`createBrowserRouter`) and define routes as objects, not scattered `<Route>` JSX.
- Route loaders fetch what a page renders before it renders. Components read data with `useLoaderData`.
- Route actions handle form submissions and return errors or redirects. Do not submit through component effects.
- Give every parent route an `errorElement`. Loader and action failures render there instead of a blank screen.
- Filters, tabs, and pagination that should survive reloads belong in search params, not component state.
- Lazy-load route modules per top-level page; never lazy-load tiny components behind the router.
- Guard routes with a parent loader that redirects unauthenticated users; still enforce authorization on the server.

## Route definition

```tsx
import { createBrowserRouter, redirect } from 'react-router-dom';
import { requireSession } from '../auth/session';
import { listOrders } from '../api/orders';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      {
        index: true,
        lazy: () => import('../pages/DashboardPage'),
      },
      {
        path: 'orders',
        loader: async ({ request }) => {
          const session = await requireSession();
          if (!session) throw redirect('/login');
          const status = new URL(request.url).searchParams.get('status') ?? 'open';
          return { orders: await listOrders({ status }) };
        },
        lazy: () => import('../pages/OrdersPage'),
      },
    ],
  },
]);
```

## Search params as state

```tsx
const [searchParams, setSearchParams] = useSearchParams();
const status = searchParams.get('status') ?? 'open';

function selectStatus(next: string) {
  setSearchParams((current) => {
    current.set('status', next);
    return current;
  });
}
```

Ignore unknown values from the URL or normalize them before the loader runs; users can type anything.

## Pending and errors

```tsx
const navigation = useNavigation();
const isNavigating = navigation.state !== 'idle';
```

Show a non-blocking indicator for background navigations. Use `useRouteError()` inside `errorElement` and never render raw error messages caused by server failures.

## Gotchas

- Multiple `useLoaderData()` calls for different route levels must be typed per route; do not cast blindly.
- Loaders run before the route renders, so a slow parent loader blocks children. Load data only where it is needed.
- `redirect()` inside a loader throws; code after it never runs. Do not wrap it in `try/catch`.
- React Router 7 lazy route modules must export `Component` (or `loader`), not a default export, unless configured otherwise.
- BrowserRouter needs a server fallback to `index.html` for deep links in production.

## Review checklist

- Does each route own its data, errors, and pending state?
- Are shareable filters in the URL?
- Is unauthenticated access redirected before rendering?
- Are lazy imports limited to page-level modules?
- Does every route tree have an error element?
