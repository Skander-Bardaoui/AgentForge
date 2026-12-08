---
name: agent-code-navigation
description: Understand an unfamiliar codebase before editing by tracing entry points, call paths, tests, and conventions. Use when joining a project, fixing a bug in unknown code, or extending a module you have not read.
---

# Agent code navigation

## When to use this skill

Use this skill on an unfamiliar repository or module, before changing code whose behavior and callers you have not verified.

## Rules

- Start from the entry point the user cares about: a route, command, page, job, or exported function. Find where it is registered.
- Trace one path end to end before exploring broadly: request to handler to service to storage, or event to consumer.
- Read the tests next to the code; they document intended behavior and reveal edge cases faster than reading every branch.
- Follow conventions you find: file naming, module boundaries, error shapes, and dependency injection. Match them.
- Prefer searching for symbols and strings over reading whole directories. Use the project's own scripts and configuration.
- Identify the build, test, and lint commands from manifests and CI configuration before running anything.
- Write down the call path and the files involved; that note becomes your plan.
- Do not modify code until you can explain how the target behavior works today.

## Discovery checklist

```text
1. Read README, package manifest, and CI workflow.
2. Locate the entry point for the requested behavior.
3. Find the handler and the service it calls.
4. Read the tests that cover that service.
5. Search for similar features to copy the established pattern.
6. Record the call path with file and line references.
```

## Example trace

```text
POST /api/orders
  src/main.ts                    registers the router
  src/http/orders-routes.ts:18   validates the body, calls ordersService.place
  src/orders/orders-service.ts   loads inventory, writes the order
  src/db/orders-repository.ts    insert with transaction
  test/orders-service.test.ts    covers out-of-stock and retry cases
```

## Working in someone else's code

- Keep edits local to the established pattern; do not introduce a second architecture.
- Reuse existing utilities and error types instead of adding parallel ones.
- When you must deviate, leave a short note explaining why.
- Run the narrowest tests first; then the full suite.

## Gotchas

- Grepping one symbol name misses dynamic registration and string-based wiring; search for the route, command, or configuration key too.
- A file that looks unused may be loaded by convention or reflection; verify before deleting.
- Legacy and current code often coexist; confirm which path is live by following the entry point.
- Assuming a framework's latest conventions can conflict with the version pinned in the manifest; check the version first.

## Review checklist

- Can you name every file on the call path?
- Do you know which tests cover the target behavior?
- Are you following the repository's existing conventions?
- Did you confirm the live code path rather than a dead one?
- Have you avoided changes before understanding the current behavior?
