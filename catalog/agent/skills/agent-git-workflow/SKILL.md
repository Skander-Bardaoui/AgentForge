---
name: agent-git-workflow
description: Keep history reviewable with small commits, clear messages, and safe branch handling. Use when committing, branching, rebasing, preparing a pull request, or resolving conflicts.
---

# Agent git workflow

## When to use this skill

Use this skill whenever you create commits, branches, pull requests, or resolve conflicts, and before any history rewriting.

## Rules

- Inspect state first: `git status`, `git diff`, and recent log style. Never commit files you have not reviewed.
- One logical change per commit. Separate refactors, formatting, and behavior changes.
- Stage specific files by path. Avoid `git add -A` when the working tree contains unrelated edits or secrets.
- Write a message that explains why the change exists, not a restatement of the diff. Follow the repository's existing style.
- Keep the main branch releasable. Test before committing; commit before switching tasks.
- Rebase or merge only what you understand. Rewriting published history requires explicit user approval.
- Resolve conflicts by reading both sides; never discard changes you do not recognize.
- Before a pull request, confirm the diff, the tests, and that no secrets or generated artifacts are included.

## Commit message shape

```text
Fix Django requirement install on Windows

The packaged catalog now runs python -m django --version on Windows
instead of python3, and Python is installed before Django. Without the
platform-specific check, a fresh machine failed at step 1.
```

## Pre-commit checklist

```bash
git status
git diff --staged
npm run lint
npm run typecheck
npm test
```

## Conflict resolution

```bash
# See the conflicted files and their state.
git status --short

# After editing, verify the merged result compiles and tests pass.
npm run typecheck && npm test

git add src/orders/order-service.ts
git commit
```

## Gotchas

- `git add .` stages build output, local config, and sometimes credentials. Stage paths explicitly.
- Amending a pushed commit rewrites shared history; create a new commit unless the user asks otherwise.
- Force-pushing to a shared branch can erase teammates' work; stop and ask.
- A gigantic commit hides the one suspicious change inside it.
- Discarding local changes to resolve a conflict can delete the user's in-progress work; stash or inspect first.

## Review checklist

- Is each commit a single, explained change?
- Did tests pass before committing?
- Are staged files exactly the ones intended?
- Is no secret or environment file staged?
- Is history rewriting limited to local, unpushed work or explicitly approved?
