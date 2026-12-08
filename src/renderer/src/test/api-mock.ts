import type {
  AgentFile,
  AgentFileConflict,
  AgentFileConflictStrategy,
  AgentFileSelection,
  AgentFilesPreview,
  AgentFileWriteResult,
  AgentForgeApi,
  AgentId,
  AgentSkillSummary,
  AppInfo,
  AppSettings,
  CatalogUpdateProgressEvent,
  CatalogUpdateStatus,
  CheckStatus,
  FrameworkCheckResult,
  FrameworkManifest,
  FrameworkRequirement,
  InstallSessionResult,
  ScaffoldOptions,
  ScaffoldSessionResult,
  SkillDetail,
  SkillSource,
  SkillSummary,
  ThemeState,
  UpdateCustomSkillInput,
} from '@shared/types';
import { AGENT_PATHS, agentSkillPath } from '@shared/agent-paths';

function requirement(
  id: string,
  name: string,
  minVersion: string,
  checkCommand: string,
): FrameworkRequirement {
  return {
    id,
    name,
    minVersion,
    checkCommand,
    versionRegex: '(\\d+\\.\\d+\\.\\d+)',
    install: {
      windows: `winget install ${id}`,
      macos: `brew install ${id}`,
      linux: `apt-get install ${id}`,
    },
  };
}

function manifest(
  input: Pick<
    FrameworkManifest,
    'id' | 'name' | 'description' | 'category' | 'language' | 'recommendedVersion'
  > &
    Partial<Pick<FrameworkManifest, 'requirements'>>,
): FrameworkManifest {
  return {
    ...input,
    logo: 'logo.svg',
    requirements: input.requirements ?? [
      requirement('node', 'Node.js', '20.19.0', 'node --version'),
    ],
    scaffold: {
      command: 'npm create {{projectName}} -- --template {{template}}',
      variables: [
        {
          name: 'projectName',
          description: 'Project directory name.',
          default: 'agentforge-app',
          required: true,
        },
        {
          name: 'template',
          description: 'Vite template name.',
          default: 'react-ts',
        },
      ],
    },
    docs: [
      {
        title: `${input.name} documentation`,
        url: 'https://example.com/docs',
      },
    ],
  };
}

export const TEST_MANIFESTS: readonly FrameworkManifest[] = [
  manifest({
    id: 'spring-boot',
    name: 'Spring Boot',
    description: 'Java services with production defaults.',
    category: 'backend',
    language: 'Java',
    recommendedVersion: '3.5',
    requirements: [requirement('jdk', 'JDK', '21.0.0', 'java -version')],
  }),
  manifest({
    id: 'nestjs',
    name: 'NestJS',
    description: 'Structured TypeScript services.',
    category: 'backend',
    language: 'TypeScript',
    recommendedVersion: '10',
    requirements: [
      requirement('node', 'Node.js', '20.19.0', 'node --version'),
      requirement('npm', 'npm', '10.0.0', 'npm --version'),
      requirement('nestjs-cli', 'NestJS CLI', '10.0.0', 'nest --version'),
    ],
  }),
  manifest({
    id: 'react',
    name: 'React',
    description: 'Component-driven interfaces.',
    category: 'frontend',
    language: 'TypeScript',
    recommendedVersion: '19',
    requirements: [
      requirement('node', 'Node.js', '20.19.0', 'node --version'),
      requirement('npm', 'npm', '10.0.0', 'npm --version'),
    ],
  }),
  manifest({
    id: 'angular',
    name: 'Angular',
    description: 'An opinionated frontend platform.',
    category: 'frontend',
    language: 'TypeScript',
    recommendedVersion: '20',
    requirements: [
      requirement('node', 'Node.js', '20.19.0', 'node --version'),
      requirement('npm', 'npm', '10.0.0', 'npm --version'),
      requirement('angular-cli', 'Angular CLI', '20.0.0', 'ng version'),
    ],
  }),
];

export function makeCheckResult(
  framework: FrameworkManifest,
  statuses: Readonly<Record<string, CheckStatus>> = {},
): FrameworkCheckResult {
  return {
    frameworkId: framework.id,
    platform: 'windows',
    results: framework.requirements.map((entry) => {
      const status = statuses[entry.id] ?? 'installed';

      return {
        requirementId: entry.id,
        name: entry.name,
        status,
        detectedVersion: status === 'missing' ? null : entry.minVersion,
        error: status === 'missing' ? `Command not found: ${entry.name}.` : null,
      };
    }),
  };
}

export interface TestApiOptions {
  frameworks?: readonly FrameworkManifest[];
  listError?: Error;
  checks?: Readonly<Record<string, FrameworkCheckResult | Error>>;
  agentFileConflicts?: readonly AgentFileConflict[];
  settings?: Partial<AppSettings>;
  catalogStatus?: CatalogUpdateStatus;
  catalogUpdateError?: Error;
  catalogProgress?: readonly CatalogUpdateProgressEvent[];
}

const agentSkills: readonly AgentSkillSummary[] = [
  {
    id: 'architecture',
    name: 'react-architecture',
    description: 'Structure React applications by feature.',
    enabled: true,
  },
  {
    id: 'testing',
    name: 'react-testing',
    description: 'Test behavior through user-visible roles.',
    enabled: false,
  },
];

const appInfo: AppInfo = {
  name: 'AgentForge',
  version: '0.1.0',
  platform: 'win32',
  versions: {
    electron: '45.0.0',
    chrome: '140.0.0',
    node: '22.0.0',
  },
};

function completedSession(frameworkId: string): InstallSessionResult {
  return {
    sessionId: 'test-session',
    frameworkId,
    platform: 'windows',
    status: 'completed',
    steps: [],
    logPath: '',
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:00:01.000Z',
  };
}

function scaffoldCommand(manifest: FrameworkManifest, options: ScaffoldOptions): string {
  const values: Record<string, string> = {
    projectName: options.name,
    groupId: options.groupId,
    ...options.options,
  };

  return manifest.scaffold.command.replace(
    /\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/g,
    (match, name: string) => values[name] ?? match,
  );
}

function completedScaffold(options: ScaffoldOptions): ScaffoldSessionResult {
  const manifest = TEST_MANIFESTS.find((framework) => framework.id === options.frameworkId);
  const projectPath = `${options.folder}\\${options.name}`;

  return {
    sessionId: 'test-scaffold-session',
    frameworkId: options.frameworkId,
    status: 'completed',
    name: options.name,
    folder: options.folder,
    projectPath,
    outputPath: projectPath,
    command: manifest ? scaffoldCommand(manifest, options) : options.name,
    exitCode: 0,
    error: null,
    logPath: '',
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:00:01.000Z',
  };
}

export function createTestApi(options: TestApiOptions = {}): AgentForgeApi {
  const frameworks = options.frameworks ?? TEST_MANIFESTS;
  let settings: AppSettings = {
    theme: 'system',
    language: 'en',
    defaultProjectsFolder: null,
    remoteCatalogUrl: 'https://github.com/agentforge-dev/catalog',
    ...options.settings,
  };
  let catalogStatus: CatalogUpdateStatus = options.catalogStatus ?? {
    source: 'bundled',
    lastUpdatedAt: null,
    frameworkCount: null,
    checksum: null,
    backupAvailable: false,
  };
  const progressListeners = new Set<(event: CatalogUpdateProgressEvent) => void>();

  const findFramework = (id: string): FrameworkManifest => {
    const found = frameworks.find((framework) => framework.id === id);

    if (!found) {
      throw new Error(`Unknown framework "${id}".`);
    }

    return found;
  };

  const skillLibrary: SkillSummary[] = agentSkills.map((skill) => ({
    id: skill.id,
    name: skill.name,
    description: skill.description,
    frameworkId: 'react',
    frameworkName: 'React',
    source: 'catalog',
    tags: [skill.id],
    enabled: skill.enabled,
  }));

  const cloneSkill = (skill: SkillSummary): SkillSummary => ({ ...skill, tags: [...skill.tags] });

  const api = {
    agentFiles: {
      listSkills: async (frameworkId: string): Promise<AgentSkillSummary[]> => {
        findFramework(frameworkId);
        return [...agentSkills];
      },
      preview: async (
        frameworkId: string,
        agentId: AgentId,
        selection: AgentFileSelection,
      ): Promise<AgentFilesPreview> => {
        const framework = findFramework(frameworkId);
        const skillFiles: AgentFile[] = selection.skillIds.map((skillId) => {
          const skill = agentSkills.find((entry) => entry.id === skillId);

          if (!skill) {
            throw new Error(`Unknown skill "${skillId}".`);
          }

          return {
            path: agentSkillPath(agentId, skillId),
            kind: AGENT_PATHS[agentId].skillKind,
            content: `# ${skill.name}\n\n${skill.description}\n`,
          };
        });

        return {
          frameworkId,
          agentId,
          files: [
            {
              path: AGENT_PATHS[agentId].instructionsFile,
              kind: 'instructions',
              content: `# ${framework.name} context\n\nSelected skills: ${
                selection.skillIds.join(', ') || 'none'
              }.\n`,
            },
            ...skillFiles,
          ],
        };
      },
      inspect: async (): Promise<AgentFileConflict[]> => [...(options.agentFileConflicts ?? [])],
      generate: async (
        _projectPath: string,
        files: readonly AgentFile[],
        strategy: AgentFileConflictStrategy = 'error',
      ): Promise<AgentFileWriteResult[]> =>
        files.map((file) => ({
          path: file.path,
          status:
            strategy === 'append'
              ? ('appended' as const)
              : strategy === 'overwrite'
                ? ('overwritten' as const)
                : ('created' as const),
        })),
    },
    getAppInfo: async () => appInfo,
    catalog: {
      list: async () => {
        if (options.listError) {
          throw options.listError;
        }

        return [...frameworks];
      },
      get: async (id: string) => frameworks.find((framework) => framework.id === id) ?? null,
      checkFramework: async (frameworkId: string) => {
        const configured = options.checks?.[frameworkId];

        if (configured instanceof Error) {
          throw configured;
        }

        return configured ?? makeCheckResult(findFramework(frameworkId));
      },
      update: async () => {
        for (const event of options.catalogProgress ?? []) {
          for (const listener of progressListeners) {
            listener(event);
          }
        }

        if (options.catalogUpdateError) {
          throw options.catalogUpdateError;
        }

        catalogStatus = {
          source: 'remote',
          lastUpdatedAt: '2026-12-07T11:42:00.000Z',
          frameworkCount: frameworks.length,
          checksum: 'a'.repeat(64),
          backupAvailable: true,
        };

        return catalogStatus;
      },
      getUpdateStatus: async () => catalogStatus,
      onUpdateProgress: (listener: (event: CatalogUpdateProgressEvent) => void) => {
        progressListeners.add(listener);
        return () => {
          progressListeners.delete(listener);
        };
      },
    },
    environment: {
      getPlatform: async () => 'windows' as const,
    },
    install: {
      start: async (frameworkId: string) => completedSession(frameworkId),
      respond: async () => true,
      cancel: async () => true,
      retryStep: async (sessionId: string) => completedSession(sessionId),
      onConfirm: (_listener: unknown) => () => undefined,
      onOutput: (_listener: unknown) => () => undefined,
      onStepStatus: (_listener: unknown) => () => undefined,
      onCheckResult: (_listener: unknown) => () => undefined,
      onSessionStatus: (_listener: unknown) => () => undefined,
    },
    scaffold: {
      pickFolder: async () => null,
      preview: async (options: ScaffoldOptions) => {
        const framework = findFramework(options.frameworkId);

        return {
          command: scaffoldCommand(framework, options),
          projectPath: options.folder ? `${options.folder}\\${options.name}` : null,
        };
      },
      start: async (options: ScaffoldOptions) => completedScaffold(options),
      cancel: async () => true,
      openFolder: async () => true,
      onOutput: (_listener: unknown) => () => undefined,
      onStatus: (_listener: unknown) => () => undefined,
    },
    settings: {
      get: async () => ({ ...settings }),
      update: async (patch) => {
        settings = { ...settings, ...patch };
        return { ...settings };
      },
    },
    skills: {
      list: async (frameworkId?: string): Promise<SkillSummary[]> =>
        skillLibrary
          .filter((skill) => !frameworkId || skill.frameworkId === frameworkId)
          .map(cloneSkill),
      get: async (frameworkId: string, skillId: string): Promise<SkillDetail | null> => {
        const found = skillLibrary.find(
          (skill) => skill.frameworkId === frameworkId && skill.id === skillId,
        );

        if (!found) {
          return null;
        }

        return {
          ...cloneSkill(found),
          content: `# ${found.name}\n\n${found.description}\n`,
        };
      },
      create: async (input): Promise<SkillSummary> => {
        const framework = findFramework(input.frameworkId);
        const id =
          input.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64) || 'custom-skill';

        if (
          skillLibrary.some((skill) => skill.frameworkId === input.frameworkId && skill.id === id)
        ) {
          throw new Error(`A skill with the ID "${id}" already exists.`);
        }

        const saved: SkillSummary = {
          id,
          name: input.name,
          description: input.description,
          frameworkId: input.frameworkId,
          frameworkName: framework.name,
          source: 'custom',
          tags: ['custom'],
          enabled: true,
        };
        skillLibrary.push(saved);
        return cloneSkill(saved);
      },
      update: async (input: UpdateCustomSkillInput): Promise<SkillSummary> => {
        const framework = findFramework(input.frameworkId);
        const position = skillLibrary.findIndex(
          (skill) =>
            skill.source === 'custom' &&
            skill.id === input.id &&
            skill.frameworkId === input.originalFrameworkId,
        );

        if (position === -1) {
          throw new Error(`Custom skill "${input.id}" was not found.`);
        }

        const saved: SkillSummary = {
          id: input.id,
          name: input.name,
          description: input.description,
          frameworkId: input.frameworkId,
          frameworkName: framework.name,
          source: 'custom',
          tags: ['custom'],
          enabled: skillLibrary[position]?.enabled ?? true,
        };
        skillLibrary[position] = saved;
        return cloneSkill(saved);
      },
      remove: async (frameworkId: string, skillId: string): Promise<boolean> => {
        const position = skillLibrary.findIndex(
          (skill) =>
            skill.source === 'custom' && skill.frameworkId === frameworkId && skill.id === skillId,
        );

        if (position === -1) {
          return false;
        }

        skillLibrary.splice(position, 1);
        return true;
      },
      setEnabled: async (
        frameworkId: string,
        skillId: string,
        source: SkillSource,
        enabled: boolean,
      ): Promise<SkillSummary> => {
        const found = skillLibrary.find(
          (skill) =>
            skill.frameworkId === frameworkId && skill.id === skillId && skill.source === source,
        );

        if (!found) {
          throw new Error(`Skill "${skillId}" was not found.`);
        }

        found.enabled = enabled;
        return cloneSkill(found);
      },
    },
    theme: {
      get: async (): Promise<ThemeState> => ({ source: 'system', resolved: 'light' }),
      set: async (source): Promise<ThemeState> => ({
        source,
        resolved: source === 'dark' ? 'dark' : 'light',
      }),
      onChanged: (_listener: unknown) => () => undefined,
    },
  } satisfies AgentForgeApi;

  return api;
}
