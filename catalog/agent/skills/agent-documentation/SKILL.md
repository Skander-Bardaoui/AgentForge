---
name: agent-documentation
description: Write documentation that tells readers when and how to use the code, with runnable examples and accurate commands. Use when adding a feature, changing behavior, onboarding readers, or recording a decision.
---

# Agent documentation

## When to use this skill

Use this skill when adding or changing user-facing behavior, public APIs, configuration, commands, or architecture decisions, and when a README or guide is outdated.

## Rules

- Lead with the task the reader is trying to accomplish, then the steps. Reference material comes after the tutorial.
- Every command and code example must be runnable as written. Test the commands after copying them from the doc.
- State prerequisites, versions, and platform differences explicitly.
- Document the why for non-obvious choices, defaults, and tradeoffs; skip restating the code.
- Keep one source of truth. Link to generated API docs and the catalog instead of duplicating tables.
- Update documentation in the same change as the behavior. Stale docs are worse than missing docs.
- Use short paragraphs, sentence-case headings, and tables only when comparing parallel facts.
- For architecture decisions, record context, options, decision, and consequences.

## README shape

```markdown
# Project name

One sentence: what it does and for whom.

## Requirements

- Node.js 20.19 or newer
- Python 3.12 (Django projects only)

## Quick start

npm ci
npm run dev

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| PORT | 3000 | HTTP listener |

## Scripts

| Command | Purpose |
| --- | --- |
| npm test | Run the suite once |

## Troubleshooting

- "command not found: python" on Windows: run the Python requirement install step, then restart the terminal.
```

## Decision record

```markdown
# Use file-based cache for catalog snapshots

## Context
Catalog updates are infrequent and must survive restarts.

## Decision
Persist validated snapshots under the app data folder.

## Consequences
Reads are offline-capable; updates require an explicit refresh.
```

## Gotchas

- Copy-pasted commands with placeholders like `<your-token>` are not runnable; show a concrete example and note the placeholder.
- Documenting internal helpers invites readers to depend on them; document the public surface.
- Screenshots without alt text and steps only in images are inaccessible and unsearchable.
- A changelog that lists commits instead of outcomes does not help users decide whether to upgrade.

## Review checklist

- Can a new reader succeed by following the doc from the top?
- Do all commands and examples work as written?
- Are prerequisites, versions, and platform notes included?
- Is the documentation updated with the behavior change?
- Are public APIs documented while internals stay private?
