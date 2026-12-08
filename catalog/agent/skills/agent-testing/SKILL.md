---
name: agent-testing
description: Write behavior-focused tests that fail for real regressions and stay readable under change. Use when adding a feature, fixing a bug, or raising confidence before a release.
---

# Agent testing

## When to use this skill

Use this skill whenever code changes: new features need coverage, bug fixes need reproduction tests, and refactors need a safety net.

## Rules

- Test observable behavior, not private helpers. If a helper needs its own test, it is a unit with a clear contract.
- Name tests by behavior: "rejects an expired token" beats "test1".
- Cover the happy path, the boundaries, and the failure path. One assertion per concept is usually enough.
- Use real values and real serialization where possible; mocks should represent contracts, not convenience.
- Keep tests independent: no shared mutable state, no order dependence, no sleeps.
- Prefer deterministic assertions. For time, inject a clock; for randomness, inject a source; for network, inject a client.
- When fixing a bug, write the failing test first and confirm it fails for the expected reason.
- Run the narrow test while iterating, then the full suite before finishing.

## Example

```typescript
describe('applyDiscount', () => {
  it('returns the original total when no code is provided', () => {
    expect(applyDiscount(100, undefined)).toBe(100);
  });

  it('subtracts a percentage discount', () => {
    expect(applyDiscount(100, { type: 'percent', value: 15 })).toBe(85);
  });

  it('never returns a negative total', () => {
    expect(applyDiscount(10, { type: 'percent', value: 200 })).toBe(0);
  });

  it('rejects a discount that exceeds the total', () => {
    expect(() => applyDiscount(10, { type: 'fixed', value: 20 })).toThrow(/exceeds/);
  });
});
```

## What to cover

- Boundaries: zero, one, maximum, empty string, empty array, null where allowed.
- State transitions: pending to failed, retry exhaustion, cancellation.
- Errors: invalid input, missing dependency, timeout, unauthorized caller.
- Persistence: round-trip through the storage layer, not only in-memory objects.

## Gotchas

- Snapshot tests of large trees hide intent and fail on unrelated changes; assert specific fields instead.
- Mocking the function under test proves nothing.
- Tests that pass with the implementation deleted are checking the mock, not the code.
- Timing-based waits produce flaky CI; await the observable condition instead.
- Coverage percentage rewards executing lines, not asserting outcomes.

## Review checklist

- Does each test fail if the behavior regresses?
- Are boundaries and failure paths covered, not only the happy path?
- Are tests independent and deterministic?
- Is the test name a sentence about behavior?
- Does the full suite pass locally and in CI?
