import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { access, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FrameworkManifest, ScaffoldOptions, ScaffoldVariable } from '@shared/types';
import { buildScaffoldCommand, startScaffold, validateScaffoldTarget } from './scaffold';
import { getFramework } from './catalog';

const { spawnMock, resolveCommandTargetMock } = vi.hoisted(() => ({
  spawnMock: vi.fn(),
  resolveCommandTargetMock: vi.fn((executable: string, args: string[]) => ({
    executable,
    args,
    windowsVerbatimArguments: false,
  })),
}));

vi.mock('node:child_process', () => ({
  spawn: spawnMock,
}));

vi.mock('./command', () => ({
  resolveCommandTarget: resolveCommandTargetMock,
}));

vi.mock('electron', () => ({
  app: {
    getAppPath: () => process.cwd(),
    getPath: () => process.cwd(),
  },
  BrowserWindow: {
    getAllWindows: () => [],
  },
  shell: {
    openPath: vi.fn(async () => ''),
  },
}));

class FakeChildProcess extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly pid = 1234;
  readonly kill = vi.fn();
}

function manifest(
  command: string,
  variables: ScaffoldVariable[],
  overrides: Partial<FrameworkManifest> = {},
): FrameworkManifest {
  return {
    id: 'react',
    name: 'React',
    description: 'Component-driven interfaces.',
    category: 'frontend',
    language: 'TypeScript',
    logo: 'logo.svg',
    recommendedVersion: '19',
    requirements: [],
    scaffold: { command, variables },
    docs: [],
    ...overrides,
  };
}

const projectNameVariable: ScaffoldVariable = {
  name: 'projectName',
  description: 'Project directory name.',
  default: 'agentforge-web',
  required: true,
};

const reactManifest = manifest(
  'npm create vite@latest {{projectName}} -- --template {{template}}',
  [
    projectNameVariable,
    {
      name: 'template',
      description: 'Vite template name.',
      default: 'react-ts',
    },
  ],
);

const springManifest = manifest(
  'curl --fail --location "https://start.spring.io/starter.zip?type=maven-project&language=java&bootVersion={{springBootVersion}}&javaVersion=21&groupId={{groupId}}&artifactId={{projectName}}&name={{projectName}}&packageName={{packageName}}&dependencies={{dependencies}}" --output "{{projectName}}.zip"',
  [
    projectNameVariable,
    { name: 'groupId', description: 'Maven group ID.', default: 'com.example' },
    {
      name: 'packageName',
      description: 'Base Java package.',
      default: 'com.example.agentforge',
    },
    { name: 'springBootVersion', description: 'Spring Boot version.', default: '3.5.0' },
    { name: 'dependencies', description: 'Initializr dependencies.', default: 'web,validation' },
  ],
  { id: 'spring-boot', name: 'Spring Boot', category: 'backend', language: 'Java' },
);

function options(overrides: Partial<ScaffoldOptions> = {}): ScaffoldOptions {
  return {
    frameworkId: 'react',
    name: 'billing-web',
    folder: 'C:\\work',
    groupId: '',
    options: {},
    ...overrides,
  };
}

const temporaryDirectories: string[] = [];

beforeEach(() => {
  spawnMock.mockReset();
  resolveCommandTargetMock.mockReset();
  resolveCommandTargetMock.mockImplementation((executable, args) => ({
    executable,
    args,
    windowsVerbatimArguments: false,
  }));
});

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'agentforge-scaffold-'));
  temporaryDirectories.push(directory);
  return directory;
}

describe('buildScaffoldCommand', () => {
  it('builds a preview for every newly added framework manifest', async () => {
    const cases = [
      {
        id: 'laravel',
        executable: 'composer',
        args: ['create-project', 'laravel/laravel', 'billing-app', '--no-interaction'],
      },
      {
        id: 'symfony',
        executable: 'composer',
        args: ['create-project', 'symfony/skeleton', 'billing-app', '--no-interaction'],
      },
      {
        id: 'django',
        executable: 'django-admin',
        args: ['startproject', 'config', 'billing-app'],
      },
      {
        id: 'nextjs',
        executable: 'npx',
        args: [
          '--yes',
          'create-next-app@latest',
          'billing-app',
          '--yes',
          '--ts',
          '--eslint',
          '--tailwind',
          '--app',
          '--src-dir',
          '--import-alias',
          '@/*',
          '--use-npm',
        ],
      },
      {
        id: 'vue',
        executable: 'npm',
        args: [
          'create',
          'vue@latest',
          'billing-app',
          '--',
          '--ts',
          '--router',
          '--pinia',
          '--vitest',
          '--eslint',
          '--prettier',
        ],
      },
    ];

    for (const testCase of cases) {
      const framework = await getFramework(testCase.id);
      expect(framework).not.toBeNull();

      const command = buildScaffoldCommand(framework!, {
        name: 'billing-app',
        groupId: '',
        options: {},
      });

      expect(command.executable).toBe(testCase.executable);
      expect(command.args).toEqual(testCase.args);
    }
  });

  it('substitutes manifest defaults into an argument array', () => {
    const command = buildScaffoldCommand(reactManifest, options());

    expect(command.executable).toBe('npm');
    expect(command.args).toEqual([
      'create',
      'vite@latest',
      'billing-web',
      '--',
      '--template',
      'react-ts',
    ]);
    expect(command.display).toBe('npm create vite@latest billing-web -- --template react-ts');
  });

  it('applies supplied options over manifest defaults', () => {
    const command = buildScaffoldCommand(
      reactManifest,
      options({ options: { template: 'react-swc-ts' } }),
    );

    expect(command.args.at(-1)).toBe('react-swc-ts');
  });

  it('keeps quoted Initializr URLs intact while substituting values', () => {
    const command = buildScaffoldCommand(
      springManifest,
      options({
        frameworkId: 'spring-boot',
        name: 'billing-core-api',
        groupId: 'com.acme.billing',
      }),
    );

    expect(command.executable).toBe('curl');
    expect(command.args).toHaveLength(5);
    expect(command.args[0]).toBe('--fail');
    expect(command.args[1]).toBe('--location');
    expect(command.args[2]).toContain('groupId=com.acme.billing');
    expect(command.args[2]).toContain('artifactId=billing-core-api');
    expect(command.args[2]).toContain('packageName=com.example.agentforge');
    expect(command.args[2]).toContain('&dependencies=web,validation');
    expect(command.args[3]).toBe('--output');
    expect(command.args[4]).toBe('billing-core-api.zip');
    expect(command.display).toContain('"https://start.spring.io/');
  });

  it('rejects shell syntax and option flags supplied as values', () => {
    expect(() =>
      buildScaffoldCommand(reactManifest, options({ name: 'billing-web; rm -rf /' })),
    ).toThrow(/Project names/);

    expect(() =>
      buildScaffoldCommand(
        reactManifest,
        options({ options: { template: '--registry=https://evil.example' } }),
      ),
    ).toThrow(/unsupported characters/);

    expect(() =>
      buildScaffoldCommand(
        reactManifest,
        options({ options: { template: '$(touch /tmp/pwned)' } }),
      ),
    ).toThrow(/unsupported characters/);
  });

  it('rejects unknown option keys and reserved fields in the option map', () => {
    expect(() =>
      buildScaffoldCommand(reactManifest, options({ options: { unknown: 'value' } })),
    ).toThrow(/Unknown scaffold option/);

    expect(() =>
      buildScaffoldCommand(reactManifest, options({ options: { projectName: 'other' } })),
    ).toThrow(/dedicated field/);
  });

  it('rejects commands that reference undeclared or unvalued variables', () => {
    const unresolved = manifest('npm create {{projectName}} -- {{missing}}', [projectNameVariable]);

    expect(() => buildScaffoldCommand(unresolved, options())).toThrow(/undefined variable/);

    const emptyValue = manifest('npm create {{projectName}} -- {{template}}', [
      projectNameVariable,
      { name: 'template', description: 'Template name.' },
    ]);

    expect(() => buildScaffoldCommand(emptyValue, options())).toThrow(/Provide a value/);
  });
});

describe('validateScaffoldTarget', () => {
  it('accepts an existing folder with an unused project path', async () => {
    const folder = await temporaryDirectory();
    const target = await validateScaffoldTarget(folder, 'billing-web');

    expect(target.folder).toBe(folder);
    expect(target.projectPath).toBe(join(folder, 'billing-web'));
  });

  it('rejects relative or missing target folders', async () => {
    await expect(validateScaffoldTarget('relative/path', 'app')).rejects.toThrow(/absolute/);

    const missing = join(await temporaryDirectory(), 'missing');
    await expect(validateScaffoldTarget(missing, 'app')).rejects.toThrow(/does not exist/);
  });

  it('rejects a file in place of a folder', async () => {
    const folder = await temporaryDirectory();
    const file = join(folder, 'not-a-folder');
    await writeFile(file, 'file');

    await expect(validateScaffoldTarget(file, 'app')).rejects.toThrow(/not a folder/);
  });

  it('rejects when the project folder already exists', async () => {
    const folder = await temporaryDirectory();
    await mkdir(join(folder, 'billing-web'));

    await expect(validateScaffoldTarget(folder, 'billing-web')).rejects.toThrow(/already exists/);
  });
});

describe('startScaffold', () => {
  it('runs the scaffold command through the resolved Windows batch target', async () => {
    const folder = await temporaryDirectory();
    const logDirectory = join(folder, 'logs');
    const batchTarget = {
      executable: 'C:\\Windows\\System32\\cmd.exe',
      args: [
        '/d',
        '/v:off',
        '/s',
        '/c',
        '""C:\\Users\\me\\AppData\\Roaming\\npm\\ng.cmd" "new" "billing-web" "--routing" "--style=css" "--package-manager=npm" "--strict" "--skip-git" "--defaults""',
      ],
      windowsVerbatimArguments: true,
    };

    resolveCommandTargetMock.mockImplementation((executable, args) =>
      executable === 'ng' ? batchTarget : { executable, args, windowsVerbatimArguments: false },
    );

    spawnMock.mockImplementation(() => {
      const child = new FakeChildProcess();
      queueMicrotask(() => {
        child.stdout.emit('data', 'CREATE billing-web/src/main.ts\n');
        child.emit('close', 0, null);
      });
      return child as unknown as ChildProcess;
    });

    const send = vi.fn();
    const result = await startScaffold(
      {
        frameworkId: 'angular',
        name: 'billing-web',
        folder,
        groupId: '',
        options: {},
      },
      { eventSink: { send }, logDirectory },
    );

    expect(result.status).toBe('completed');
    expect(result.exitCode).toBe(0);
    expect(resolveCommandTargetMock).toHaveBeenCalledWith('ng', [
      'new',
      'billing-web',
      '--routing',
      '--style=css',
      '--package-manager=npm',
      '--strict',
      '--skip-git',
      '--defaults',
    ]);
    expect(spawnMock).toHaveBeenCalledWith(
      batchTarget.executable,
      batchTarget.args,
      expect.objectContaining({
        shell: false,
        cwd: folder,
        windowsVerbatimArguments: true,
      }),
    );
    expect(send).toHaveBeenCalledWith(
      expect.stringContaining('scaffold'),
      expect.objectContaining({ status: 'completed' }),
    );
  });

  it('creates the project directory for manifests that require it', async () => {
    const folder = await temporaryDirectory();
    const logDirectory = join(folder, 'logs');
    const projectPath = join(folder, 'billing-api');

    spawnMock.mockImplementation(() => {
      const child = new FakeChildProcess();
      queueMicrotask(() => child.emit('close', 0, null));
      return child as unknown as ChildProcess;
    });

    const result = await startScaffold(
      {
        frameworkId: 'django',
        name: 'billing-api',
        folder,
        groupId: '',
        options: {},
      },
      { eventSink: { send: vi.fn() }, logDirectory },
    );

    expect(result.status).toBe('completed');
    await expect(access(projectPath)).resolves.toBeUndefined();
    expect(spawnMock).toHaveBeenCalledWith(
      'django-admin',
      ['startproject', 'config', 'billing-api'],
      expect.objectContaining({ cwd: folder }),
    );
  });

  it('removes an empty project directory when the scaffold fails', async () => {
    const folder = await temporaryDirectory();
    const logDirectory = join(folder, 'logs');
    const projectPath = join(folder, 'billing-api');

    spawnMock.mockImplementation(() => {
      const child = new FakeChildProcess();
      queueMicrotask(() => child.emit('close', 1, null));
      return child as unknown as ChildProcess;
    });

    const result = await startScaffold(
      {
        frameworkId: 'django',
        name: 'billing-api',
        folder,
        groupId: '',
        options: {},
      },
      { eventSink: { send: vi.fn() }, logDirectory },
    );

    expect(result.status).toBe('failed');
    await expect(access(projectPath)).rejects.toThrow();
  });
});
