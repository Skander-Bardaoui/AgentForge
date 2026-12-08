---
name: agent-debugging
description: Diagnose failures systematically by reproducing them, isolating the cause, and proving the fix with a regression test. Use when a test fails, behavior differs from expectations, or an error has no obvious source.
---

# Agent debugging

## When to use this skill

Use this skill when something is broken and the cause is not obvious: failing tests, runtime exceptions, flaky behavior, wrong output, or a regression after a change.

## Rules

- Reproduce the failure before changing code. Record the exact command, input, and observed output.
- Read the full error and stack trace. The message usually names the failing file and line; start there.
- Form one hypothesis at a time and design the cheapest experiment that disproves it.
- Change one variable per experiment. Reverting to compare is faster than reasoning about two differences.
- Prefer evidence over intuition: add a temporary log, assertion, or minimal reproduction script, then remove it.
- Check the boundaries first: null and empty inputs, time zones, encodings, environment variables, versions, and platform paths.
- Once the cause is found, write a regression test that fails without the fix and passes with it.
- Verify the fix against the original reproduction, then run the surrounding test suite for side effects.

## Isolation techniques

```bash
# Shrink the failing test set until one test remains
npm test -- --run src/orders/order-service.test.ts

# Compare behavior with the change reverted
git stash push -- src/orders/order-service.ts
git stash pop

# Find the first commit that changed behavior when the repo has history
git bisect start HEAD v1.8.0
git bisect run npm test
```

```typescript
// Temporary instrumentation: log the boundary value once, then delete it.
console.debug({ orderId, payload, total: payload.total }, 'order.total.before-round');
```

## Failure categories

- Reproducible on every run: logic or data bug; use a minimal unit test.
- Only in CI: environment, ordering, locale, time zone, or concurrency; reproduce with the same settings.
- Intermittent: shared state, missing awaits, unawaited promises, or timeouts; look for tests that pass alone and fail together.
- Only after deploy: configuration drift, missing migrations, or a different data shape.

## Gotchas

- Fixing the symptom (catching the exception, retrying) hides the cause and makes the next failure harder.
- Editing several files at once destroys the ability to attribute the change that fixed it.
- Deleting or skipping the failing test is not a fix.
- A stack trace from a wrapper often hides the real frame; follow `cause` chains.

## Review checklist

- Is the failure reproduced with a documented command?
- Is the cause identified, not just the symptom?
- Does a regression test fail without the fix?
- Are temporary logs and debug edits removed?
- Did the full suite stay green after the change?
