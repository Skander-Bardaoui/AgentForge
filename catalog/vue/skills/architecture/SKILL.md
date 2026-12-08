---
name: vue-architecture
description: Structure Vue applications with single-file components, composables, Pinia stores, and typed API modules.
---

# Vue architecture

## When to use this skill

Use this skill when adding a view, extracting a composable, creating a store, or deciding where data fetching and routing belong.

## Layout

```text
src/
  views/
  components/
  composables/
  stores/
  services/
  router/
  features/
    orders/
      components/
      composables/
      api.ts
      types.ts
```

## Rules

- Feature folders own their components, composables, API functions, and types. Shared UI moves to `src/components` only after a second consumer appears.
- Views compose features and handle route parameters. They do not build URLs or parse HTTP responses.
- Composables (`useOrders`, `usePagination`) own reusable stateful logic and return refs and functions.
- Pinia setup stores own one domain of shared client state. Server data stays in a query layer or the store that owns it, not duplicated.
- Route components are lazy-loaded and named. Guards stay small and delegate to auth or permission modules.
- Use `computed` for derived values and watchers only for side effects.
- Keep API calls in typed functions that return domain models and normalize errors.

## Review checklist

- Is state owned by exactly one layer?
- Are components presentational where possible?
- Are routes lazy-loaded and typed?
- Are props and emits explicit?
- Does each feature carry its own tests?
