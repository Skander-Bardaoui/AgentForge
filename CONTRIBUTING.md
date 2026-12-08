# Contributing to AgentForge

Thanks for helping improve AgentForge. This guide covers development expectations, extending the catalog, and adding agent adapters.

## Ground rules

- Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` before opening a pull request. All four must pass.
- Every feature includes unit tests colocated with the code (`<module>.test.ts` / `<Component>.test.tsx`).
- All system commands live in `src/main` and must be whitelisted by a catalog manifest. Never import `node:child_process` in the renderer or preload.
- The renderer never gets filesystem, shell, or Node.js access. Add narrow, task-specific IPC methods and validate every renderer-supplied argument.
- Keep the design system: Tailwind tokens, sentence-case labels, one accent blue, no gradients or emojis.

## Add a framework to the catalog

The catalog is loaded from `catalog/` in development and from the packaged app. Each framework directory name must match the manifest `id`. The complete schema is in [`catalog/README.md`](../catalog/README.md).

A framework directory contains:

```text
catalog/sveltekit/
  manifest.yaml
  context.md
  logo.svg
  skills/
    sveltekit-architecture/
      SKILL.md
```

```yaml
id: sveltekit
name: SvelteKit
description: Full-stack Svelte framework with file-based routing and server-side rendering.
category: fullstack
language: TypeScript
logo: logo.svg
recommendedVersion: '2'
requirements:
  - id: node
    name: Node.js
    minVersion: '20.19.0'
    checkCommand: node --version
    versionRegex: 'v(\d+\.\d+\.\d+)'
    install:
      windows: winget install --id OpenJS.NodeJS.LTS --exact
      macos: brew install node@20
      linux: sudo apt-get install -y nodejs npm
  - id: npm
    name: npm
    minVersion: '10.0.0'
    checkCommand: npm --version
    versionRegex: '(\d+\.\d+\.\d+)'
    install:
      windows: npm install --global npm@10
      macos: npm install --global npm@10
      linux: npm install --global npm@10
scaffold:
  command: npx sv create {{projectName}} --template {{template}} --types ts
  variables:
    - name: projectName
      description: Directory name for the generated application.
      default: agentforge-sveltekit
      required: true
    - name: template
      description: SvelteKit starter template.
      default: minimal
docs:
  - title: SvelteKit documentation
    url: https://svelte.dev/docs/kit
  - title: Svelte CLI
    url: https://svelte.dev/docs/cli/overview
```

- `logo.svg` is a local asset referenced by relative filename. Remote URLs are rejected.
- Every placeholder in `scaffold.command` needs a matching variable.
- `scaffold.createProjectDirectory: true` pre-creates the destination when the scaffolder requires it (used by Django).
- The manifest parser rejects unknown fields, duplicate requirement IDs, invalid kebab-case identifiers, invalid regexes, and undeclared placeholders.

`context.md` becomes project context in generated agent instructions. Keep it specific and actionable:

```markdown
# SvelteKit context

## Stack

- SvelteKit 2 with TypeScript and Vite.
- Routes live in `src/routes`; server-only code uses `+page.server.ts`, `+layout.server.ts`, and `+server.ts`.

## Conventions

- Keep shared modules in `src/lib` and server utilities in `src/lib/server`.
- Never import `$lib/server` modules into client components.
```

Each `skills/<skill>/SKILL.md` needs YAML frontmatter with a unique `name` and a clear `description`, followed by rules a coding agent can apply:

```markdown
---
name: sveltekit-architecture
description: Structure SvelteKit applications around routes, load functions, form actions, and server-only modules.
---

# SvelteKit architecture

- Keep route files focused on composition and data loading.
- Put reusable server logic in `src/lib/server`.
- Validate form input on the server.
```

Validate locally with `npm test` and `npm run dev`. Add or update unit tests whenever you change catalog validation, environment checks, install behavior, or agent file generation.

## Add a new agent adapter

Adapters are typed classes that produce validated in-memory files. They do not execute commands or touch the filesystem; the main-process writer persists files after user confirmation.

### 1. Extend shared types and paths

Update the `AgentId` union in `src/shared/types.ts`:

```typescript
export type AgentId = 'claude-code' | 'opencode' | 'qoder' | 'cursor';
```

Add its configuration in `src/shared/agent-paths.ts`:

```typescript
'cursor': {
  instructionsFile: 'AGENTS.md',
  skillsDir: '.cursor/rules',
  skillFileTemplate: '.cursor/rules/{skill}.md',
  skillKind: 'rule',
  skillsHeading: 'Project rules',
},
```

`skillKind: 'rule'` strips skill frontmatter from generated rules; use `'skill'` when the tool expects complete `SKILL.md` files.

### 2. Register the adapter

Update `AGENT_IDS` and add a class in `src/main/services/agentFiles.ts`:

```typescript
export const AGENT_IDS = [
  'claude-code',
  'opencode',
  'qoder',
  'cursor',
] as const satisfies readonly AgentId[];

export class CursorAdapter extends BaseAgentAdapter {
  readonly id = 'cursor' as const;
  readonly name = 'Cursor';
  readonly lead =
    'Cursor reads this file from the project root and applies project rules from `.cursor/rules/`.';
}
```

Add it to the typed registry — TypeScript fails until every `AgentId` is registered:

```typescript
export const AGENT_ADAPTERS: Readonly<Record<AgentId, AgentAdapter>> = {
  'claude-code': new ClaudeCodeAdapter(),
  opencode: new OpenCodeAdapter(),
  qoder: new QoderAdapter(),
  cursor: new CursorAdapter(),
};
```

### 3. Add the renderer option

Add an entry to `AGENTS` in `src/renderer/src/lib/setup-steps.ts` and an icon in `AGENT_ICONS` in `src/renderer/src/pages/AiAgentPage.tsx`.

```typescript
{
  id: 'cursor',
  name: 'Cursor',
  description: 'Writes AGENTS.md and reusable rules under .cursor.',
  provider: 'Cursor',
  skills: 4,
  recommended: false,
  fileHint: 'AGENTS.md · .cursor/rules/',
}
```

### 4. Add tests

Extend `src/main/services/agentFiles.test.ts` to assert the instruction file path and header, the rule path and frontmatter removal, and validation of the new `AgentId` through IPC argument schemas. Also verify the adapter produces no files outside the configured paths and rejects invalid skill IDs.

Do not add a generic command runner for an adapter. If an agent needs a process, add a narrow main-process service with catalog allowlisting, parsed arguments, `shell: false`, timeouts, cancellation, and output redaction — plus unit tests.

## Publish a remote catalog

The updater downloads `catalog.zip` plus `catalog.sha256` from the latest GitHub release assets or from raw files on `main`. The checksum must hash the ZIP itself, not a GitHub-generated source archive.

```powershell
Compress-Archive -Path catalog -DestinationPath catalog.zip -Force
$hash = (Get-FileHash catalog.zip -Algorithm SHA256).Hash.ToLower()
Set-Content -Path catalog.sha256 -Value "$hash  catalog.zip"
gh release create catalog-2026.12.0 catalog.zip catalog.sha256 `
  --title "Catalog 2026.12.0" `
  --notes "Adds SvelteKit and updates React requirements."
```

The updater validates the checksum, extracts the archive, validates every manifest, stages the catalog, and only then replaces the active catalog, keeping `catalog-backup/` for rollback. Set the repository URL in **Settings → Remote URL**; only HTTPS GitHub repository URLs are accepted.

## Commit style

- Use short, imperative commit subjects (`Add Vue.js catalog entry`).
- Keep commits focused; separate catalog data, main-process behavior, and renderer UI changes.
