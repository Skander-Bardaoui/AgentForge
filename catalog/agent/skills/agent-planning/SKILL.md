---
name: agent-planning
description: Plan work before editing code by restating the goal, listing constraints, and choosing the smallest verifiable change. Use when a task spans multiple files, is ambiguous, or risks breaking existing behavior.
---

# Agent planning

## When to use this skill

Use this skill at the start of any non-trivial task: new features, cross-file changes, migrations, bug fixes without a clear cause, or requests that describe a goal rather than a change.

## Rules

- Restate the goal in one sentence and list the constraints you must preserve before touching files.
- Identify what "done" looks like: which command proves it, which test fails today and passes after, which observable behavior changes.
- Explore the relevant code first. Read callers, tests, and configuration before designing the edit.
- Break the work into steps that each leave the repository in a working state. Prefer several small commits over one large rewrite.
- Name the risky parts explicitly: data migrations, public APIs, auth, persisted formats, deleted code.
- Choose the smallest change that satisfies the goal. Do not bundle refactors, renames, or dependency upgrades into a bug fix.
- If two approaches are plausible, state the tradeoff and pick one; do not implement both.
- Stop and report when the task turns out to require a decision only the user can make.

## Plan template

```text
Goal: what the user gets when this is done.
Constraints: behavior, APIs, formats, and tests that must not change.
Current behavior: what the code does today and where.
Steps:
  1. ...
  2. ...
Verification: the exact command or manual check that proves each step.
Risks: what could break and how it is covered.
```

## Example

```text
Goal: logout must clear the session cookie on every response path.
Constraints: keep the existing /login redirects and cookie attributes.
Current behavior: SessionService.clear() exists but RefreshTokenFilter skips it on 401.
Steps:
  1. Add a test that asserts Set-Cookie expires on 401.
  2. Call clear() from the 401 handler.
  3. Run the auth test suite.
Risks: other 401 paths share the handler; verify each caller.
```

## Gotchas

- Planning without reading the code produces steps that do not match the repository; spend the first minutes locating the real entry points.
- A plan that cannot name its verification command usually hides an untested assumption.
- Large plans invite scope creep; cut anything that is not required by the stated goal.
- Editing while planning is a sign the plan was unnecessary; for one-line fixes, skip the ceremony and just fix it.

## Review checklist

- Does the plan state the goal, constraints, and verification?
- Is every step independently verifiable?
- Are risky changes called out with a fallback?
- Is the scope limited to what the user asked for?
- Does the plan survive contact with the actual code?
