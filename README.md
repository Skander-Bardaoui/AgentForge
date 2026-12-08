<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <img alt="AgentForge — configure the stack, verify the tools, forge AI-ready projects" src="docs/assets/hero-light.svg">
  </picture>
</div>

<p align="center">
  <a href="https://github.com/Skander-Bardaoui/AgentForge/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Skander-Bardaoui/AgentForge?style=flat-square&color=1D4ED8&labelColor=0F172A"></a>
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/platform-Windows%2011-1D4ED8?style=flat-square&labelColor=0F172A">
  <img alt="Electron 45" src="https://img.shields.io/badge/Electron-45-1D4ED8?style=flat-square&labelColor=0F172A">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-1D4ED8?style=flat-square&labelColor=0F172A">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-1D4ED8?style=flat-square&labelColor=0F172A"></a>
</p>

<p align="center">
  <b>AgentForge</b> is an enterprise-grade desktop workspace that turns local framework setup into one guarded, reproducible flow:
  pick a framework, verify the toolchain, install only what is missing, scaffold the project, and generate agent instructions and skills.
</p>

<div align="center">
  <img src="docs/assets/demo.gif" alt="Selecting a framework, verifying installed tools, and reaching a green environment check in AgentForge" width="920">
</div>

## Why AgentForge

| Guarded by design | Real toolchain checks | Agent-ready output |
| --- | --- | --- |
| The renderer never touches Node.js. Every privileged action crosses a typed IPC bridge, uses catalog-allowlisted commands, and runs with `shell: false` and hard timeouts. | Requirements come from validated framework manifests. Versions are parsed with semver, ANSI output is handled, and missing tools are installed only after an explicit per-step confirmation. | The final step writes `CLAUDE.md`, `AGENTS.md`, or Qoder context plus reusable skills, tailored to the framework you configured. |

## The five-step flow

1. **Framework** — browse nine validated frameworks with real logos, filter by category or search, and see live tool status per framework.
2. **Environment** — compare installed versions against manifest requirements, with clear installed, outdated, and missing states.
3. **Installation** — review each missing tool, confirm every command, watch streamed output, cancel or retry, and keep a redacted session log.
4. **Project** — configure scaffold variables and inspect the exact command before anything runs.
5. **AI agent** — generate project context and skills for Claude Code, OpenCode, or Qoder, with a diff preview before writing files.

## Screenshots

| Framework catalog — light | Framework catalog — dark |
| --- | --- |
| ![Catalog in light mode](docs/screenshots/catalog-light.png) | ![Catalog in dark mode](docs/screenshots/catalog-dark.png) |

| Environment verification | Tool installation |
| --- | --- |
| ![Environment verification for Laravel](docs/screenshots/environment-dark.png) | ![Tool installation review](docs/screenshots/installation-dark.png) |

| Project configuration | AI agent preparation |
| --- | --- |
| ![Project configuration](docs/screenshots/project-dark.png) | ![AI agent preparation](docs/screenshots/ai-agent-dark.png) |

## Supported frameworks

| Framework | Category | Language | Target version |
| --- | --- | --- | --- |
| Angular | Frontend | TypeScript | 20 |
| React | Frontend | TypeScript | 19 |
| Vue.js | Frontend | TypeScript | 3.5 |
| NestJS | Backend | TypeScript | 10 |
| Spring Boot | Backend | Java | 3.5 |
| Django | Backend | Python | 5.2 |
| Symfony | Backend | PHP | 7.3 |
| Laravel | Fullstack | PHP | 12 |
| Next.js | Fullstack | TypeScript | 16 |

The catalog lives in [`catalog/`](catalog/) and is validated at load time. See [`catalog/README.md`](catalog/README.md) for the manifest schema.

## Install

### Windows (recommended)

1. Open the [latest release](https://github.com/Skander-Bardaoui/AgentForge/releases/latest).
2. Download `AgentForge-<version>-setup-x64.exe`.
3. Run the installer, choose a directory if you want, and launch AgentForge from the Start menu or desktop shortcut.

The installer is per-user and does not require administrator rights. Builds are not code-signed yet, so Windows SmartScreen may show a warning — choose **More info** → **Run anyway**.

**Requirements:** Windows 10 or 11 on x64. Network access is only needed while installing tools or scaffolding a project.

### macOS and Linux

The release workflow also packages unsigned macOS (DMG/ZIP) and Linux (AppImage/DEB) artifacts on every `v*` tag. They are convenience builds for local evaluation; the Windows installer is the tested path.

## Development

```bash
npm ci
npm run dev
```

The first run downloads the Electron binary; after that the renderer and main process reload independently.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server and Electron window |
| `npm run build` | Type-check and produce production bundles in `out/` |
| `npm run lint` | ESLint with zero warnings allowed |
| `npm run typecheck` | Type-check main/preload and renderer projects |
| `npm test` | Run the Vitest unit suite |
| `npm run test:e2e` | Build and run the Playwright Electron smoke test |
| `npm run dist:win` | Build the Windows NSIS installer in `dist/` |
| `npm run format` | Format the repository with Prettier |

A change is complete only when `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass. Contributions must include unit tests; see [CONTRIBUTING.md](CONTRIBUTING.md) for the catalog and agent-adapter guides.

## Architecture

```text
src/
  main/                Electron main process, IPC handlers, services
    services/          catalog, environment checks, installer, scaffold,
                       agent files, skills, settings, remote catalog
  preload/index.ts     contextBridge surface exposed as window.agentForge
  renderer/src/        React application (pages, components, store)
  shared/              IPC channels, shared types, agent path config
catalog/               validated framework catalog (manifests, context, logos, skills)
build/                 app icon source
docs/                  README assets and screenshots
e2e/                   Playwright Electron smoke test
```

### Security boundaries

- `contextIsolation` and `sandbox` are enabled; `nodeIntegration` is disabled; renderer navigation and window creation are denied.
- The renderer can only call the typed `window.agentForge` API. It has no Node.js, filesystem, or shell access.
- IPC channels are declared in [`src/shared/constants.ts`](src/shared/constants.ts), and every renderer-supplied argument is validated in the main process.
- Catalog manifests are declarative data; loading a manifest never executes `checkCommand`, `install`, or `scaffold.command`.
- Version checks and installs run only in main-process services with parsed executables, argument arrays, timeouts, cancellation, and output redaction.
- Windows `.cmd`/`.bat` shims run through ComSpec with `/d /v:off /s /c` and `windowsVerbatimArguments`; renderer input never reaches a command interpreter.

## Releases

Every `v*` tag triggers [`.github/workflows/release.yml`](.github/workflows/release.yml):

1. Lint, test, and build the application.
2. Package Windows, macOS, and Linux installers.
3. Attach the artifacts to the GitHub release for the tag.

To publish a new version:

```bash
npm version patch
git push
git push origin v0.1.1
```

## License

[MIT](LICENSE)
