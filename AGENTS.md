# AgentForge agent instructions

AgentForge is an enterprise-grade Electron desktop application for configuring frameworks, verifying local toolchains, scaffolding projects, and generating AI coding-agent context and skills.

## Stack

- Electron 45 with electron-vite 5 and Vite 7
- React 18, React Router 7, Zustand 5
- TypeScript 5.9 in strict mode
- Tailwind CSS 3.4 with class-based dark mode
- Vitest 5 and Testing Library, ESLint 10, Prettier 3
- npm (use `npm ci` for reproducible installs once a lockfile exists)

## Commands

| Command              | Purpose                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `npm run dev`        | Start the Vite dev server and the Electron window; downloads the Electron binary on first use |
| `npm run build`      | Type-check and produce production bundles in `out/`                                           |
| `npm run lint`       | Run ESLint with zero warnings allowed                                                         |
| `npm test`           | Run the Vitest suite once                                                                     |
| `npm run test:watch` | Run Vitest in watch mode                                                                      |
| `npm run typecheck`  | Type-check main/preload and renderer projects                                                 |
| `npm run format`     | Format the repository with Prettier                                                           |

## Folder structure

```text
src/
  main/                  Electron main process only
    index.ts             App lifecycle, CSP, window ownership
    window.ts            Secure BrowserWindow construction
    ipc/                 ipcMain handlers; one module per domain
    services/            Business logic and all system-command execution
  preload/
    index.ts             contextBridge surface exposed as window.agentForge
  renderer/
    index.html           Renderer entry HTML
    src/
      main.tsx           React root and HashRouter
      App.tsx            Route table
      pages/             Route-level components
      components/        Reusable presentational components
      hooks/             React hooks
      store/             Zustand stores
      styles/            Global CSS and design tokens
      test/              Vitest setup
  shared/
    constants.ts         App name, IPC channels, literal unions
    types.ts             Types shared across process boundaries
catalog/
  <framework-id>/
    manifest.yaml        Validated framework definition, requirements, and scaffolds
    context.md           Project context for generated agent instructions
    logo.svg             Local logo asset referenced by the manifest
    skills/<skill>/SKILL.md  Agent skills with YAML frontmatter and instructions
  agent/
    skills/<skill>/SKILL.md  Cross-framework agent skills offered to every project
```

`stitch_agentforge_developer_workspace_ui/` contains read-only UI design references. The Tailwind tokens mirror its design system; do not edit that folder.

## Architecture and security rules

1. `contextIsolation` is enabled, `nodeIntegration` is disabled, `sandbox` is enabled, and renderer navigation/window creation is denied.
2. The renderer must never access Node.js. It communicates through the typed `window.agentForge` API defined in `src/shared/types.ts`, implemented in `src/preload/index.ts`, and served by handlers in `src/main/ipc/`.
3. Every IPC channel name lives in `src/shared/constants.ts`. Validate all renderer-supplied IPC arguments in the main process before use.
4. Do not expose generic command execution, filesystem, or shell APIs over IPC. Expose narrow, task-specific methods.
5. Keep secrets and privileged logic out of the renderer. Network and filesystem access belongs in the main process.
6. Production loads renderer assets from disk; development loads the electron-vite dev server. A Content-Security-Policy header is applied in `src/main/index.ts`.

## System command rule

**All system commands are executed only in `src/main` and only if whitelisted by the catalog.**

- Never import `node:child_process` outside `src/main`. The renderer and preload must not spawn processes.
- Every executable, argument array, timeout, and purpose must have a matching entry in the target framework's `catalog/<framework-id>/manifest.yaml`.
- Catalog manifests are declarative data. The catalog loader must never execute `checkCommand`, `install`, or `scaffold.command` strings.
- Version checks run only through `src/main/services/environment.ts` and only for requirements returned by the catalog loader. Parse executable and arguments, keep `shell: false`, enforce the 10-second timeout, and never accept a renderer-supplied command.
- Invoke executables directly with an argument array. Never use `shell: true` or interpolate renderer input into a command string.
- On Windows, catalog commands that resolve to `.cmd` or `.bat` shims (`npm`, `nest`, `ng`, `mvn`) run through the system `ComSpec` with `/d /v:off /s /c`, `shell: false`, and `windowsVerbatimArguments`. The shared resolver in `src/main/services/command.ts` validates and quotes every token and rejects quotes, percent signs, and line breaks. This is the only command-interpreter path; `.exe` and `.com` always run directly, and renderer input never reaches it.
- Prefer `execFile`/`spawn` with an allowlisted executable path or a catalog-defined binary name. Validate catalog data at load time.
- Add a catalog entry, a main-process service, and unit tests together. A command without a catalog entry must not run.
- Install commands run only through `src/main/services/installer.ts`, only for missing requirements, and only after an explicit renderer confirmation for each step. The installer parses arguments, keeps `shell: false`, enforces a 10-minute per-command timeout, supports cancellation and retry, redacts output, and writes a per-session log under the Electron app data directory.
- Process-tree cancellation may invoke the platform `taskkill` utility with the PID of an installer child process. That is internal cleanup, not a catalog command, and must never accept renderer-supplied arguments.
- Do not add a scaffold runner until the corresponding main service enforces timeouts, cancellation, argument validation, and output redaction.

## Naming conventions

- React components and pages: `PascalCase.tsx` with named `PascalCase` exports (`HomePage.tsx`, `AppShell.tsx`).
- Hooks: `useThing.ts` with a `useThing` export.
- Stores, services, and utilities: `kebab-case.ts` (`theme-store.ts`, `app-service.ts`).
- Types and interfaces: `PascalCase`. Constants: `SCREAMING_SNAKE_CASE`.
- Test files: colocate as `<module>.test.ts` or `<Component>.test.tsx`.
- IPC channels: `domain:action` (`theme:set`). Catalog framework IDs and directories: `kebab-case` (`spring-boot`).
- CSS: use Tailwind utilities and the semantic tokens; avoid arbitrary hex values in components.

## Testing rule

**Every feature must include unit tests.**

- Colocate tests with the code they cover and run them with `npm test`.
- Renderer behavior uses Vitest + Testing Library; main-process services mock Electron modules and test validation/business logic.
- A feature is not complete until `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass.
- Cover the happy path plus relevant boundaries: IPC argument validation, command allowlisting, theme resolution, and state transitions.

## Visual language

- Use the Stitch design system: Inter for UI, JetBrains Mono for code, an 8px spacing grid, 8px default radius, and subtle card shadows.
- Light canvas `#F8FAFC`, surfaces `#FFFFFF`, borders `#E2E8F0`, primary text `#0F172A`, secondary text `#64748B`.
- Single accent blue `#1D4ED8` (hover `#1E40AF`, tint `#EFF6FF`). Green/amber/red are status-only.
- Dark mode uses the `dark` class on `<html>` and the matching token set in `src/renderer/src/styles/global.css`.
- Write sentence-case labels. No gradients, emojis, glassmorphism, or decorative status colors.
