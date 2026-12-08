# React context

## Stack

- React 19 with TypeScript, Vite, and npm.
- The generated `react-ts` template uses React DOM `createRoot`, strict TypeScript, and Vite's development server.
- Add routing, server-state, and styling libraries only when the application needs them.
- Vitest with Testing Library and MSW is the default choice for new application tests.

## Commands

```bash
npm install
npm run dev
npm run build
npm run preview
npm run lint
npx vitest run
```

The Vite template may not include a test configuration. Add Vitest, Testing Library, and a jsdom setup before claiming `npm test` exists. Keep the package scripts in sync with the tools actually installed.

## Architecture

- Group code by feature (`src/features/orders`) and keep route-level composition in `src/pages` or `src/app`.
- A feature owns its components, hooks, API functions, and types. Shared UI belongs in `src/components` only when at least two features use it.
- Keep data fetching outside presentational components. A page or feature hook coordinates loading, errors, and empty states.
- Use React Router route modules or nested routes for application structure. Lazy-load large route trees.
- Use server-state libraries such as TanStack Query for remote data when the app needs caching, retries, and invalidation. Use Zustand or component state for client-only state.
- Prefer composition and children over prop drilling through many layers. Use context for stable cross-cutting values, not as a general data store.
- Keep accessibility part of the component contract: semantic elements, labels, focus management, and keyboard interaction.

## Conventions

- Components and pages use `PascalCase.tsx` with named exports. Hooks start with `use`.
- Type component props explicitly. Avoid `React.FC` when a plain function with typed props is clearer.
- Keys must be stable domain identifiers, never array indexes for reorderable lists.
- Derive values during render instead of mirroring props into state with effects.
- Handle loading, empty, error, and success states explicitly.
- Keep API calls in typed functions that return domain models. Validate untrusted runtime payloads at the boundary when the backend contract is not generated.
- Use environment variables only for public build-time values such as `VITE_API_URL`; never place secrets in renderer bundles.
- Format and lint with the project's configured tools; do not add a second formatter.

## Testing

- Test behavior through user-visible roles and labels, not component internals.
- Use Testing Library queries such as `getByRole`, `getByLabelText`, and `findByText`.
- Mock HTTP at the network boundary with MSW rather than mocking every hook.
- Use `userEvent` for interaction and `waitFor` for asynchronous assertions.
- Test loading, error, empty, and success states for feature pages.
- Avoid snapshots as the primary assertion; they hide intent and change noisily.

## Things to avoid

- `useEffect` for derived state, event handling, or data that can be computed during render.
- Global stores for form state, hover state, or values used by one component tree.
- Direct DOM manipulation when React state or refs can express the behavior.
- `dangerouslySetInnerHTML` with user or API content.
- Tokens stored in `localStorage` for long-lived sessions without a documented threat model.
- Copying server data into multiple stores and letting the copies drift.
- Uncontrolled list keys, missing error boundaries, and inaccessible custom controls.
