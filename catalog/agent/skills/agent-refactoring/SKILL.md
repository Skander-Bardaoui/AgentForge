---
name: agent-refactoring
description: Restructure code in small verified steps that preserve behavior and keep the build green. Use when reducing duplication, renaming, extracting modules, or simplifying logic before adding a feature.
---

# Agent refactoring

## When to use this skill

Use this skill when behavior must stay the same while structure improves: extracting a module, splitting a large function, renaming concepts, removing duplication, or preparing code for a feature.

## Rules

- Refactor only with a safety net: tests that assert current behavior, or a reproducible manual check.
- Change structure and behavior in separate steps. Never mix a refactor with a feature or bug fix in one commit.
- Work in small steps that each compile and pass tests. Stop before the step that depends on an unfinished design.
- Rename one concept at a time across the codebase; update call sites, tests, docs, and serialized names deliberately.
- Extract when a boundary is clear: a function with one responsibility, a module with a stable interface, a value object with invariants.
- Delete code only after confirming it is unreachable. Search for dynamic references before removing an export.
- Keep public interfaces stable during internal refactors; adapt at the edges rather than changing every caller.
- Re-run the full suite after each step, not only the touched test file.

## Safe sequence

```text
1. Add characterization tests for the behavior you are about to touch.
2. Move code with no edits; update imports; run tests.
3. Rename symbols; update references; run tests.
4. Simplify logic in one function; run tests.
5. Remove the old path; run tests.
```

## Example

```typescript
// Before: one function validates, persists, and sends mail.
async function registerUser(input: RegisterInput) {
  if (!input.email.includes('@')) throw new Error('Invalid email');
  const user = await db.users.insert({ email: input.email });
  await mailer.send(user.email, 'Welcome');
  return user;
}

// After: separate the concerns without changing the observed outcome.
async function registerUser(input: RegisterInput) {
  const email = parseEmail(input.email);
  const user = await usersRepository.create({ email });
  await mailer.sendWelcome(user.email);
  return user;
}
```

## Gotchas

- A refactor with no tests is a rewrite gamble; add characterization tests first.
- Renaming a serialized field breaks persisted data and API clients; use an explicit migration or keep the wire name.
- "While I'm here" cleanups expand the diff and make review and rollback harder.
- Extracting every small block creates indirection without reducing complexity; extract boundaries that will actually be reused or tested.

## Review checklist

- Is the diff free of behavior changes?
- Does every step build and pass tests?
- Are callers, tests, and docs updated for every rename?
- Are unreachable exports actually unreferenced?
- Is the result simpler to read than the original?
