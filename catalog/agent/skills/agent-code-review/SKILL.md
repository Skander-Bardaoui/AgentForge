---
name: agent-code-review
description: Review changes for correctness, security, readability, and missing tests before calling work complete. Use when finishing a change, reviewing a diff, or preparing a pull request.
---

# Agent code review

## When to use this skill

Use this skill before reporting a task as complete, when reviewing a colleague's diff, or when asked to audit a file or pull request.

## Rules

- Read the whole diff before commenting. Understand the intent, then judge the implementation against it.
- Review in this order: correctness, security, data integrity, failure handling, tests, then style.
- Verify each changed behavior against at least one test or a manual reproduction. Untested behavior is unverified behavior.
- Look for missing cases: empty collections, null, unauthorized callers, retries, timeouts, concurrent writers.
- Check error paths return useful messages without leaking secrets or internal paths.
- Confirm that new code is reachable and used; flag dead code, unused exports, and leftover debug statements.
- Keep comments actionable and specific: name the file, line, problem, and suggested fix.
- Do not rewrite working code to match personal style during a review.

## Severity levels

- Blocking: wrong results, security holes, data loss, unhandled failure on a normal path.
- Should fix: missing tests for new logic, ignored errors, inconsistent validation, misleading names.
- Nice to have: readability, duplication, naming; never blocks.

## Review checklist

- [ ] Does the change do what the description claims?
- [ ] Are all inputs validated at the boundary?
- [ ] Do error paths preserve the original cause and avoid leaking internals?
- [ ] Are authorization checks present on every new operation?
- [ ] Are secrets, tokens, and personal data absent from logs and fixtures?
- [ ] Do tests cover the happy path and the boundary cases?
- [ ] Are names and structure understandable without the diff?
- [ ] Did lint, typecheck, tests, and build run and pass?

## Example finding

```text
Blocking: src/api/orders.ts:42
parseOrder accepts any JSON and reads customer.email without checking presence.
A malformed payload throws inside the handler and returns 500 instead of 400.
Validate the body with the existing orderSchema and return a typed error.
Add a test with a missing email field.
```

## Gotchas

- A green test suite proves only what the tests assert; skim the diff for behavior no test exercises.
- Reviewing style first burns attention before correctness is checked.
- Generated files and lockfiles can hide hand edits; read them only when the change touches them.
- Approving because CI passed ignores tests that cannot fail.

## Reporting

- Order findings by severity and include the file and line for each.
- Verify every claim against the code before writing it; do not assume.
- Separate blocking issues from suggestions in the summary.
- State explicitly when no issues were found and what was checked.
