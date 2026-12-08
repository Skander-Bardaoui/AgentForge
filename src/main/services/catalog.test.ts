import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogLoader, CatalogValidationError } from './catalog';

vi.mock('electron', () => ({
  app: {
    getAppPath: () => process.cwd(),
  },
}));

const temporaryDirectories: string[] = [];

async function createCatalogDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'agentforge-catalog-'));
  temporaryDirectories.push(directory);
  return directory;
}

async function writeManifest(
  catalogDirectory: string,
  frameworkId: string,
  manifest: string,
): Promise<void> {
  const frameworkDirectory = join(catalogDirectory, frameworkId);
  await mkdir(frameworkDirectory, { recursive: true });
  await writeFile(join(frameworkDirectory, 'manifest.yaml'), manifest, 'utf8');
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe('CatalogLoader', () => {
  it('loads and caches every valid framework manifest', async () => {
    const loader = new CatalogLoader(resolve('catalog'));

    const frameworks = await loader.listFrameworks();
    const cached = await loader.listFrameworks();

    expect(frameworks.map((framework) => framework.id)).toEqual([
      'angular',
      'django',
      'laravel',
      'nestjs',
      'nextjs',
      'react',
      'spring-boot',
      'symfony',
      'vue',
    ]);
    expect(cached).toBe(frameworks);
    expect(await loader.getFramework('spring-boot')).toMatchObject({
      id: 'spring-boot',
      category: 'backend',
      language: 'Java',
      requirements: [expect.objectContaining({ id: 'jdk', minVersion: '21.0.0' })],
    });
    expect(await loader.getFramework('missing')).toBeNull();
  });

  it('loads framework context and parsed skills for agent generation', async () => {
    const loader = new CatalogLoader(resolve('catalog'));

    const context = await loader.getAgentContext('react');
    const cached = await loader.getAgentContext('react');

    expect(cached).toBe(context);
    expect(context.frameworkId).toBe('react');
    expect(context.context).toContain('# React context');
    expect(context.skills.map((skill) => skill.id)).toEqual([
      'accessibility',
      'architecture',
      'data-fetching',
      'forms',
      'performance',
      'routing',
      'security',
      'state-management',
      'styling',
      'testing',
    ]);
    const architecture = context.skills.find((skill) => skill.id === 'architecture');
    expect(architecture).toMatchObject({
      id: 'architecture',
      name: 'react-architecture',
      description: expect.stringContaining('Structure React applications'),
    });
    expect(architecture?.content).toContain('## When to use this skill');
  });

  it('rejects context requests for unknown frameworks', async () => {
    const loader = new CatalogLoader(resolve('catalog'));

    await expect(loader.getAgentContext('missing')).rejects.toThrow(/was not found/);
  });

  it('loads shared agent skills once and caches them', async () => {
    const loader = new CatalogLoader(resolve('catalog'));

    const skills = await loader.getAgentSkills();
    const cached = await loader.getAgentSkills();

    expect(cached).toBe(skills);
    expect(skills.map((skill) => skill.id)).toEqual([
      'agent-code-navigation',
      'agent-code-review',
      'agent-debugging',
      'agent-documentation',
      'agent-git-workflow',
      'agent-performance',
      'agent-planning',
      'agent-refactoring',
      'agent-security-review',
      'agent-testing',
    ]);
    expect(skills.every((skill) => skill.description.length > 0)).toBe(true);
    expect(skills.find((skill) => skill.id === 'agent-planning')?.content).toContain(
      '## When to use this skill',
    );
  });

  it('loads context and validated skills for every added framework', async () => {
    const loader = new CatalogLoader(resolve('catalog'));
    const expectedSkills: Record<string, string[]> = {
      django: [
        'architecture',
        'async',
        'caching',
        'celery',
        'drf',
        'migrations',
        'orm-performance',
        'security',
        'settings',
        'testing',
      ],
      laravel: [
        'api-resources',
        'architecture',
        'auth',
        'caching-locks',
        'eloquent',
        'events-broadcasting',
        'queues-horizon',
        'security',
        'testing',
        'validation',
      ],
      nextjs: [
        'architecture',
        'auth',
        'caching',
        'images-fonts',
        'metadata-seo',
        'route-handlers',
        'security',
        'server-actions',
        'testing',
      ],
      symfony: [
        'architecture',
        'caching-ratelimit',
        'doctrine',
        'http-client',
        'messenger',
        'scheduler',
        'security',
        'serialization',
        'testing',
      ],
      vue: [
        'accessibility',
        'architecture',
        'composables',
        'forms',
        'performance',
        'routing',
        'security',
        'state-management',
        'testing',
      ],
    };

    for (const [frameworkId, skillIds] of Object.entries(expectedSkills)) {
      const context = await loader.getAgentContext(frameworkId);

      expect(context.frameworkId).toBe(frameworkId);
      expect(context.context.length).toBeGreaterThan(0);
      expect(context.skills.map((skill) => skill.id)).toEqual(skillIds);
    }
  });

  it('rejects catalog skills without name and description frontmatter', async () => {
    const catalogDirectory = await createCatalogDirectory();

    await writeManifest(
      catalogDirectory,
      'broken',
      [
        'id: broken',
        'name: Broken',
        'description: Skill validation fixture.',
        'category: backend',
        'language: TypeScript',
        'logo: logo.svg',
        "recommendedVersion: '1'",
        'requirements:',
        '  - id: node',
        '    name: Node.js',
        "    minVersion: '20.0.0'",
        '    checkCommand: node --version',
        '    versionRegex: "(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)"',
        '    install:',
        '      windows: echo install',
        '      macos: echo install',
        '      linux: echo install',
        'scaffold:',
        '  command: echo {{projectName}}',
        '  variables:',
        '    - name: projectName',
        '      description: Project name.',
        'docs:',
        '  - title: Documentation',
        '    url: https://example.com',
      ].join('\n'),
    );
    await writeFile(join(catalogDirectory, 'broken', 'context.md'), '# Broken context\n', 'utf8');
    await mkdir(join(catalogDirectory, 'broken', 'skills', 'architecture'), { recursive: true });
    await writeFile(
      join(catalogDirectory, 'broken', 'skills', 'architecture', 'SKILL.md'),
      '# Missing frontmatter\n',
      'utf8',
    );

    const loader = new CatalogLoader(catalogDirectory);

    await expect(loader.getAgentContext('broken')).rejects.toThrow(/frontmatter/);
  });

  it('rejects a manifest that does not match the schema', async () => {
    const catalogDirectory = await createCatalogDirectory();

    await writeManifest(
      catalogDirectory,
      'broken',
      [
        'id: broken',
        'name: Broken',
        'description: Invalid category.',
        'category: desktop',
        'language: TypeScript',
        'logo: logo.svg',
        "recommendedVersion: '1'",
        'requirements: []',
        'scaffold:',
        '  command: echo hello',
        '  variables: []',
        'docs: []',
      ].join('\n'),
    );

    const loader = new CatalogLoader(catalogDirectory);

    await expect(loader.listFrameworks()).rejects.toBeInstanceOf(CatalogValidationError);
    await expect(loader.listFrameworks()).rejects.toThrow(/category/);
  });

  it('rejects a manifest whose id does not match its directory', async () => {
    const catalogDirectory = await createCatalogDirectory();

    await writeManifest(
      catalogDirectory,
      'expected-name',
      [
        'id: different-name',
        'name: Different',
        'description: ID mismatch.',
        'category: backend',
        'language: Java',
        'logo: logo.svg',
        "recommendedVersion: '1'",
        'requirements:',
        '  - id: jdk',
        '    name: JDK',
        "    minVersion: '21.0.0'",
        '    checkCommand: java -version',
        '    versionRegex: "version \\"([^\\"]+)\\""',
        '    install:',
        '      windows: install-jdk',
        '      macos: install-jdk',
        '      linux: install-jdk',
        'scaffold:',
        '  command: echo {{projectName}}',
        '  variables:',
        '    - name: projectName',
        '      description: Project name.',
        'docs:',
        '  - title: Documentation',
        '    url: https://example.com',
      ].join('\n'),
    );

    const loader = new CatalogLoader(catalogDirectory);

    await expect(loader.listFrameworks()).rejects.toThrow(/must match its directory name/);
  });

  it('rejects a scaffold placeholder without a declared variable', async () => {
    const catalogDirectory = await createCatalogDirectory();

    await writeManifest(
      catalogDirectory,
      'broken',
      [
        'id: broken',
        'name: Broken',
        'description: Undeclared scaffold variable.',
        'category: backend',
        'language: Java',
        'logo: logo.svg',
        "recommendedVersion: '1'",
        'requirements:',
        '  - id: jdk',
        '    name: JDK',
        "    minVersion: '21.0.0'",
        '    checkCommand: java -version',
        '    versionRegex: "version \\"([^\\"]+)\\""',
        '    install:',
        '      windows: install-jdk',
        '      macos: install-jdk',
        '      linux: install-jdk',
        'scaffold:',
        '  command: echo {{projectName}}',
        '  variables: []',
        'docs:',
        '  - title: Documentation',
        '    url: https://example.com',
      ].join('\n'),
    );

    const loader = new CatalogLoader(catalogDirectory);

    await expect(loader.listFrameworks()).rejects.toThrow(/undefined variable "projectName"/);
  });
});
