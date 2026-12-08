# Next.js context

## Stack

- Next.js 16 with the App Router, React 19, TypeScript, Tailwind CSS, ESLint, and npm.
- The scaffold uses `src/` and the `@/*` import alias.
- Server Components are the default. Client Components are opt-in and stay at the leaves of the tree.
- Route Handlers and Server Actions provide server-side mutations.

## Commands

```bash
npm install
npm run dev
npm run build
npm run start
npm run lint
npx tsc --noEmit
```

Keep the build clean before shipping. `npm run build` surfaces server/client boundary mistakes that the dev server tolerates.

## Architecture

- Organize routes with the filesystem: `app/<segment>/page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, and `not-found.tsx`.
- Use route groups such as `app/(marketing)` and `app/(app)` to separate layouts without changing URLs.
- Fetch data in Server Components or server-only data modules under `src/lib` or `src/server`. Never import server-only code into Client Components.
- Use Server Actions for form mutations and Route Handlers for external APIs or webhooks. Validate every payload on the server.
- Keep shared presentational components in `src/components`. A feature owns its route segment, server data access, and tests.
- Prefer streaming and Suspense with `loading.tsx` over blocking whole pages.
- Use the Metadata API for titles and social cards instead of manual `<head>` tags.

## Conventions

- Default to async Server Components. Add `'use client'` only when the component needs state, effects, refs, or browser APIs.
- Keep Client Components small and pass serializable props. Do not pass functions or class instances across the boundary.
- Use `next/link`, `next/image`, and `next/font` for navigation, images, and fonts.
- Read environment variables on the server. Only `NEXT_PUBLIC_*` values reach the browser, so never place secrets there.
- Colocate route-specific tests. Use descriptive route and component names.
- Define cache and revalidation behavior explicitly for remote data. Do not rely on implicit defaults you cannot explain.

## Testing

- Use Vitest with React Testing Library for Client Components and shared UI.
- Test Server Components and data access through integration tests or the running application; they do not render in jsdom.
- Use Playwright for critical user journeys such as sign-in, checkout, and form submission.
- Cover loading, error, empty, and unauthorized states for each route segment.
- Mock external HTTP at the network boundary, not the framework's data layer.

## Things to avoid

- `'use client'` at the top of large trees or layout files.
- Client-side `useEffect` fetching for data that a Server Component can load.
- Secrets in `NEXT_PUBLIC_*` variables or in client bundles.
- Unvalidated Server Action input or direct database access from Client Components.
- Disabling ESLint rules or TypeScript checks to hide boundary errors.
- Caching personalized responses in shared caches without an explicit key.
