# Vue.js context

## Stack

- Vue 3.5 with TypeScript, Vite, Vue Router, Pinia, Vitest, ESLint, and Prettier.
- The scaffold uses `<script setup lang="ts">` single-file components.
- Vite serves the application in development and produces the production bundle.
- Vue Test Utils and jsdom cover component behavior.

## Commands

```bash
npm install
npm run dev
npm run build
npm run preview
npm run lint
npx vitest run
npx vue-tsc --build
```

Run lint, tests, and the type check before shipping. Keep generated output and local environment files out of version control.

## Architecture

- Group code by feature (`src/features/orders`) with feature-local components, composables, stores, and API modules.
- Route-level views live in `src/views`; reusable UI lives in `src/components` only when at least two features use it.
- Use Vue Router with lazy-loaded route components and named routes. Keep route guards small and explicit.
- Use Pinia setup stores for shared client state. A store owns one domain and exposes actions, not raw mutation hooks.
- Put remote data access in typed modules under `src/services`. Components should not build URLs or parse responses.
- Use composables (`useOrders`, `usePagination`) to share stateful logic instead of mixins.
- Derive values with `computed`; keep watchers for side effects only.

## Conventions

- Always use `<script setup lang="ts">` with typed `defineProps` and `defineEmits`.
- Name components in `PascalCase` and composables with the `use` prefix.
- Prefer `ref` for primitives and `reactive` for grouped mutable state. Return refs from composables explicitly.
- Never mutate props. Emit an event or accept a typed model with explicit update semantics.
- Use `v-if` for conditional rendering and `v-show` for frequent visibility toggles. Always key `v-for` with stable IDs.
- Sanitize or avoid `v-html`; Vue escapes interpolated text by default.
- Use environment variables only for public build-time values such as `VITE_API_URL`.

## Testing

- Mount components with Vue Test Utils and assert through roles, labels, and visible text.
- Provide real Pinia stores with `createTestingPinia` or a fresh `createPinia()` per test, and a memory router for route-aware components.
- Use `flushPromises` or `waitFor` for asynchronous updates instead of arbitrary timeouts.
- Test loading, empty, error, and success states for feature views.
- Keep unit tests focused on behavior; use Playwright for end-to-end journeys once routing and APIs are stable.

## Things to avoid

- Prop mutation, `this`-style options API patterns in new code, or global event buses.
- Storing derived state in Pinia or duplicating server data across stores.
- `v-html` with untrusted content or tokens stored in `localStorage` without a threat model.
- Direct DOM manipulation when refs and reactive state express the same behavior.
- Oversized components that mix data fetching, form state, and presentation.
- Disabling ESLint, Prettier, or TypeScript checks to make a change pass.
