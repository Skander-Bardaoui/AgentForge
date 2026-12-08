---
name: nextjs-testing
description: Test Next.js client components with Vitest and cover server routes and journeys with integration or Playwright tests.
---

# Next.js testing

## When to use this skill

Use this skill when adding a component, route, server action, or data loader and you need confidence without mocking the framework away.

## Choose the right level

- Client components and shared UI: Vitest with React Testing Library.
- Server Components, data loaders, and route handlers: integration tests against the running server or focused tests of extracted server functions.
- Critical journeys: Playwright against a production build.

## Client components

- Render behavior through roles and labels, not internal state.
- Mock network calls at `fetch` or the module boundary, not every hook.
- Cover loading, error, empty, and success states.
- Keep `'use client'` components small so their tests stay fast.

## Server behavior

- Extract validation and data logic into plain functions under `src/server` and unit test them.
- Test Route Handlers by invoking them with a `Request` or through the dev server.
- Use a disposable test database or transaction rollback for write paths.
- Assert authorization failures, validation errors, and not-found responses.

## End-to-end

- Build the application before running Playwright: `npm run build` then start it.
- Use stable role-based selectors and test IDs only as a last resort.
- Test one critical flow per spec and keep data setup explicit.

## Review checklist

- Does the test fail if the feature breaks?
- Is the server/client boundary exercised where it matters?
- Are external services faked at the network edge?
- Do tests run without a network connection?
