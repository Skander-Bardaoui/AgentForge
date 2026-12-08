# Framework catalog

Each directory describes one framework that AgentForge can configure, verify, and scaffold. Directory names use `kebab-case` and must match the manifest `id`.

```text
catalog/
  <framework-id>/
    manifest.yaml        Validated framework definition and command templates
    context.md           Project context for generated agent instructions
    logo.svg             Local logo asset referenced by the manifest
    skills/
      <skill-name>/
        SKILL.md         Agent skill with YAML frontmatter and instructions
```

`src/main/services/catalog.ts` loads every `manifest.yaml`, validates it with zod, caches the result, and exposes `listFrameworks()` and `getFramework(id)`. Invalid YAML, schema violations, duplicate IDs, and directory/ID mismatches reject the catalog load.

## `manifest.yaml` schema

| Field                              | Type    | Required | Notes                                                          |
| ---------------------------------- | ------- | -------- | -------------------------------------------------------------- |
| `id`                               | string  | yes      | `kebab-case`; must match the directory name.                   |
| `name`                             | string  | yes      | Display name.                                                  |
| `description`                      | string  | yes      | One sentence describing the framework and target.              |
| `category`                         | enum    | yes      | `backend`, `frontend`, or `fullstack`.                         |
| `language`                         | string  | yes      | Primary language.                                              |
| `logo`                             | string  | yes      | Path to a local logo, relative to the framework directory.     |
| `recommendedVersion`               | string  | yes      | Version AgentForge recommends for new projects.                |
| `requirements`                     | array   | yes      | At least one local toolchain requirement.                      |
| `requirements[].id`                | string  | yes      | Unique `kebab-case` ID within the framework.                   |
| `requirements[].name`              | string  | yes      | Human-readable tool name.                                      |
| `requirements[].minVersion`        | string  | yes      | Minimum supported version.                                     |
| `requirements[].checkCommand`      | string  | yes      | Declarative version-check command. Not executed by the loader. |
| `requirements[].versionRegex`      | string  | yes      | Valid regular expression with a capture group for the version. |
| `requirements[].install`           | object  | yes      | Install command for `windows`, `macos`, and `linux`.           |
| `scaffold.command`                 | string  | yes      | Command template. Placeholders use `{{variableName}}`.         |
| `scaffold.variables`               | array   | yes      | Variables referenced by the command.                           |
| `scaffold.variables[].name`        | string  | yes      | Unique `camelCase` identifier.                                 |
| `scaffold.variables[].description` | string  | yes      | Explains the value the user supplies.                          |
| `scaffold.variables[].default`     | string  | no       | Default value shown for the variable.                          |
| `scaffold.variables[].required`    | boolean | no       | Whether the user must provide a value.                         |
| `scaffold.createProjectDirectory`  | boolean | no       | Create the empty project directory before the command runs.    |
| `docs`                             | array   | yes      | At least one documentation link.                               |
| `docs[].title`                     | string  | yes      | Link label.                                                    |
| `docs[].url`                       | string  | yes      | Absolute HTTP or HTTPS URL.                                    |

The loader rejects unknown fields and scaffold placeholders that are not declared variables.

## Example

```yaml
id: vite
name: Vite
description: Fast frontend build tooling for modern web applications.
category: frontend
language: TypeScript
logo: logo.svg
recommendedVersion: '7'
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
scaffold:
  command: npm create vite@latest {{projectName}} -- --template {{template}}
  variables:
    - name: projectName
      description: Project directory name.
      required: true
    - name: template
      description: Vite template name.
      default: react-ts
docs:
  - title: Vite guide
    url: https://vite.dev/guide/
```

## Skills

Each skill directory contains a `SKILL.md` with YAML frontmatter:

```markdown
---
name: vite-architecture
description: Choose Vite project structure and build configuration deliberately.
---

# Vite architecture
```

The `name` must be unique and descriptive. The `description` states when an agent should load the skill. The body contains concrete rules, examples, and failure modes.

## Command policy

All system commands are executed only in `src/main` and only if whitelisted by the catalog.

- Loading a manifest must never execute `checkCommand`, `install`, or `scaffold.command`.
- Version checks run only through `src/main/services/environment.ts`, only for requirements returned by the catalog loader. The service parses the command into an executable and argument array, disables the shell, caps output, and enforces a 10-second timeout.
- On Windows, commands that resolve to `.cmd` or `.bat` shims (such as `npm`, `nest`, `ng`, and `mvn`) are run through the system `ComSpec` by the shared resolver in `src/main/services/command.ts`, with validated and quoted tokens. Renderer input never reaches the command interpreter.
- `install` strings are executed only through `src/main/services/installer.ts`, only for missing requirements returned by the environment checker. Every step requires an explicit renderer confirmation before it runs.
- The installer parses install commands into executable and argument arrays, keeps `shell: false`, rejects unsupported shell syntax, streams output, enforces a 10-minute per-command timeout, supports cancellation and retry, redacts secrets from output and logs, and re-checks the requirement after a successful command.
- `scaffold.command` strings are declarations only and are not executed.
- Future command runners must reject shell interpolation, enforce timeouts, support cancellation, redact output, and have unit tests.
- Never expose generic command, filesystem, or shell execution over IPC.
- A manifest declaration is data, not permission to run arbitrary text.
