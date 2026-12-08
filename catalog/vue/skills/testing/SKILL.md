---
name: vue-testing
description: Test Vue components and composables with Vitest, Vue Test Utils, Pinia, and memory routing.
---

# Vue testing

## When to use this skill

Use this skill when adding a component, composable, store, or route view and you need a regression test that exercises user behavior.

## Component tests

- Mount with `@vue/test-utils` and `createTestingPinia()` or a fresh `createPinia()` per test.
- Provide a memory router when the component uses `useRoute`, `useRouter`, `RouterLink`, or `RouterView`.
- Query by role, label, or visible text; avoid reaching into component internals.
- Use `await flushPromises()` for async updates and assert the rendered result.
- Cover loading, empty, error, and success states.

```ts
const wrapper = mount(OrderList, {
  global: {
    plugins: [
      createTestingPinia({ stubActions: false }),
      createRouter({ history: createMemoryHistory(), routes }),
    ],
  },
});
```

## Composables and stores

- Test composables by mounting a small host component that uses them.
- Test store actions directly for state transitions and API calls.
- Mock API modules with `vi.mock` at the module boundary and assert the calls the UI makes.

## Type and lint checks

- Run `npx vue-tsc --build` so template types are checked.
- Keep ESLint and Prettier passing; do not disable rules to hide a real type error.

## Review checklist

- Does the test fail if the behavior breaks?
- Are async updates awaited?
- Is router and store state isolated between tests?
- Are only external boundaries mocked?
- Do tests cover failure paths?
