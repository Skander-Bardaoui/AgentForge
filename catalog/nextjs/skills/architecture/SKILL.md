---
name: nextjs-architecture
description: Structure Next.js App Router projects with server components, route segments, server actions, and small client boundaries.
---

# Next.js architecture

## When to use this skill

Use this skill when adding a route, fetching data, designing a layout, or deciding whether code belongs on the server or client.

## Layout

```text
src/
  app/
    layout.tsx
    page.tsx
    (marketing)/
      page.tsx
    dashboard/
      page.tsx
      loading.tsx
      error.tsx
  components/
  lib/
    data/
    validation/
  server/
```

## Rules

- Server Components are the default. Add `'use client'` only for state, effects, refs, or browser APIs.
- Fetch data in Server Components or server-only modules. Keep credentials and database clients out of client bundles.
- Use Server Actions for form mutations and Route Handlers for webhooks, streaming, or external APIs.
- Validate Server Action input with a schema before writing data.
- Use route groups to share layouts without changing URLs. Keep route segments small and composable.
- Use `loading.tsx`, Suspense, and `error.tsx` for each route that can fail or wait.
- Keep `next/link`, `next/image`, and the Metadata API in the component that owns the route.

## Review checklist

- Is every data fetch on the server unless it must be interactive?
- Are client components small and at the leaves?
- Is caching and revalidation behavior explicit?
- Are server actions validated and authorized?
- Do routes handle loading, error, empty, and not-found states?
