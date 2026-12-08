import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AGENT_PATHS } from '@shared/agent-paths';
import type { AgentFile, FrameworkManifest } from '@shared/types';
import {
  AGENT_ADAPTERS,
  AGENT_IDS,
  generateAgentFiles,
  inspectAgentFiles,
  listAgentSkills,
  previewAgentFiles,
} from './agentFiles';
import type { CatalogSkill } from './catalog';
import { createCustomSkill } from './skills';

vi.mock('electron', () => ({
  app: {
    getAppPath: () => process.cwd(),
    getPath: () => tmpdir(),
  },
}));

const framework: FrameworkManifest = {
  id: 'react',
  name: 'React',
  description: 'Component-driven interfaces.',
  category: 'frontend',
  language: 'TypeScript',
  logo: 'logo.svg',
  recommendedVersion: '19',
  requirements: [],
  scaffold: { command: 'echo', variables: [] },
  docs: [],
};

const skill: CatalogSkill = {
  id: 'react-architecture',
  name: 'react-architecture',
  description: 'Structure React applications by feature.',
  content: [
    '---',
    'name: react-architecture',
    'description: Structure React applications by feature.',
    '---',
    '',
    '# React architecture',
    '',
    'Keep feature folders cohesive.',
    '',
  ].join('\n'),
};

const buildInput = {
  framework,
  context: '# React context\n\nUse Vite and TypeScript.',
  skills: [skill],
};

const temporaryDirectories: string[] = [];
let skillsDirectory: string;

beforeAll(async () => {
  skillsDirectory = await mkdtemp(join(tmpdir(), 'agentforge-agent-skills-'));
  process.env.AGENTFORGE_SKILLS_DIR = skillsDirectory;
});

afterAll(async () => {
  delete process.env.AGENTFORGE_SKILLS_DIR;
  await rm(skillsDirectory, { recursive: true, force: true });
});

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'agentforge-agent-files-'));
  temporaryDirectories.push(directory);
  return directory;
}

describe('agent adapters', () => {
  it('registers one adapter for every supported agent', () => {
    expect(Object.keys(AGENT_ADAPTERS).sort()).toEqual([...AGENT_IDS].sort());

    for (const agentId of AGENT_IDS) {
      expect(AGENT_ADAPTERS[agentId].id).toBe(agentId);
      expect(AGENT_ADAPTERS[agentId].config).toBe(AGENT_PATHS[agentId]);
    }
  });

  it('builds Claude Code instructions and skill paths', () => {
    const files = AGENT_ADAPTERS['claude-code'].buildFiles(buildInput);

    expect(files.map((file) => file.path)).toEqual([
      'CLAUDE.md',
      '.claude/skills/react-architecture/SKILL.md',
    ]);
    expect(files[0]).toMatchObject({ kind: 'instructions' });
    expect(files[0]?.content).toContain('# React context');
    expect(files[0]?.content).toContain('Claude Code');
    expect(files[0]?.content).toContain('.claude/skills/react-architecture/SKILL.md');
    expect(files[1]).toMatchObject({ kind: 'skill' });
    expect(files[1]?.content).toBe(`${skill.content.trimEnd()}\n`);
  });

  it('builds OpenCode instructions and skill paths', () => {
    const files = AGENT_ADAPTERS['opencode'].buildFiles(buildInput);

    expect(files.map((file) => file.path)).toEqual([
      'AGENTS.md',
      '.opencode/skills/react-architecture/SKILL.md',
    ]);
    expect(files[0]?.content).toContain('OpenCode');
    expect(files[0]?.content).toContain('.opencode/skills/react-architecture/SKILL.md');
    expect(files[1]?.content).toContain('# React architecture');
  });

  it('builds Qoder AGENTS.md and markdown rules without frontmatter', () => {
    const files = AGENT_ADAPTERS.qoder.buildFiles(buildInput);

    expect(files.map((file) => file.path)).toEqual([
      'AGENTS.md',
      '.qoder/rules/react-architecture.md',
    ]);
    expect(files[0]?.content).toContain('Qoder');
    expect(files[0]?.content).toContain('## Project rules');
    expect(files[0]?.content).toContain('.qoder/rules/react-architecture.md');
    expect(files[1]?.kind).toBe('rule');
    expect(files[1]?.content).not.toContain('---');
    expect(files[1]?.content).toContain('# React architecture');
  });

  it('states when no skills are selected', () => {
    const files = AGENT_ADAPTERS['claude-code'].buildFiles({ ...buildInput, skills: [] });

    expect(files).toHaveLength(1);
    expect(files[0]?.content).toContain('No catalog skills are selected for this project.');
  });
});

describe('previewAgentFiles', () => {
  it('reads context and the selected skills from the catalog', async () => {
    const skills = await listAgentSkills('react');

    expect(skills.map((entry) => entry.id)).toEqual([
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

    const preview = await previewAgentFiles('react', 'qoder', { skillIds: ['architecture'] });

    expect(preview.files.map((file) => file.path)).toEqual([
      'AGENTS.md',
      '.qoder/rules/architecture.md',
    ]);
    expect(preview.files[0]?.content).toContain('# React context');
    expect(preview.files[1]?.content).toContain('# React architecture');
  });

  it('rejects skills that are not in the catalog', async () => {
    await expect(
      previewAgentFiles('react', 'claude-code', { skillIds: ['missing-skill'] }),
    ).rejects.toThrow(/Unknown skill/);
  });

  it('generates shared agent skills for any framework', async () => {
    const preview = await previewAgentFiles('react', 'claude-code', {
      skillIds: ['agent-planning'],
    });

    expect(preview.files.map((file) => file.path)).toEqual([
      'CLAUDE.md',
      '.claude/skills/agent-planning/SKILL.md',
    ]);
    expect(preview.files[0]?.content).toContain('`agent-planning`');
    expect(preview.files[1]?.content).toContain('# Agent planning');
  });

  it('includes custom skills in generated agent files', async () => {
    const created = await createCustomSkill({
      frameworkId: 'react',
      name: 'React review',
      description: 'Review components for accessibility and testability.',
      content: '# Review checklist\n\n- Prefer semantic markup.\n',
    });

    expect(created).toMatchObject({
      id: 'react-review',
      source: 'custom',
      enabled: true,
    });

    const skills = await listAgentSkills('react');

    expect(skills).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'react-review', enabled: true })]),
    );

    const preview = await previewAgentFiles('react', 'claude-code', {
      skillIds: ['architecture', 'react-review'],
    });

    expect(preview.files.map((file) => file.path)).toEqual([
      'CLAUDE.md',
      `.claude/skills/architecture/SKILL.md`,
      '.claude/skills/react-review/SKILL.md',
    ]);
    expect(preview.files[2]?.content).toContain('# Review checklist');
    expect(preview.files[2]?.content).toContain('name: React review');
  });
});

describe('agent file generation', () => {
  const files: AgentFile[] = [
    { path: 'CLAUDE.md', kind: 'instructions', content: '# Project context\n' },
    {
      path: '.claude/skills/react-architecture/SKILL.md',
      kind: 'skill',
      content: '# React architecture\n',
    },
  ];

  it('creates missing files and directories', async () => {
    const directory = await temporaryDirectory();

    const results = await generateAgentFiles(directory, files);

    expect(results).toEqual([
      { path: 'CLAUDE.md', status: 'created' },
      { path: '.claude/skills/react-architecture/SKILL.md', status: 'created' },
    ]);
    expect(await readFile(join(directory, 'CLAUDE.md'), 'utf8')).toBe('# Project context\n');
    expect(
      await readFile(
        join(directory, '.claude', 'skills', 'react-architecture', 'SKILL.md'),
        'utf8',
      ),
    ).toBe('# React architecture\n');
  });

  it('reports conflicts and refuses to overwrite without a strategy', async () => {
    const directory = await temporaryDirectory();
    await writeFile(join(directory, 'CLAUDE.md'), '# Existing\n', 'utf8');

    const conflicts = await inspectAgentFiles(directory, files);

    expect(conflicts).toEqual([{ path: 'CLAUDE.md' }]);
    await expect(generateAgentFiles(directory, files)).rejects.toThrow(/Refusing to overwrite/);
    expect(await readFile(join(directory, 'CLAUDE.md'), 'utf8')).toBe('# Existing\n');
  });

  it('overwrites existing files when requested', async () => {
    const directory = await temporaryDirectory();
    await writeFile(join(directory, 'CLAUDE.md'), '# Existing\n', 'utf8');

    const results = await generateAgentFiles(directory, files, 'overwrite');

    expect(results[0]).toEqual({ path: 'CLAUDE.md', status: 'overwritten' });
    expect(await readFile(join(directory, 'CLAUDE.md'), 'utf8')).toBe('# Project context\n');
  });

  it('appends to existing files when requested', async () => {
    const directory = await temporaryDirectory();
    await writeFile(join(directory, 'CLAUDE.md'), '# Existing\n', 'utf8');

    const results = await generateAgentFiles(directory, files, 'append');

    expect(results[0]).toEqual({ path: 'CLAUDE.md', status: 'appended' });
    expect(await readFile(join(directory, 'CLAUDE.md'), 'utf8')).toBe(
      '# Existing\n\n# Project context\n',
    );
  });

  it('rejects paths that escape the project folder or duplicate entries', async () => {
    const directory = await temporaryDirectory();

    await expect(
      generateAgentFiles(directory, [
        { path: '../outside.md', kind: 'instructions', content: '# Nope\n' },
      ]),
    ).rejects.toThrow(/Invalid agent file path/);

    await expect(
      generateAgentFiles(directory, [
        { path: '/absolute.md', kind: 'instructions', content: '# Nope\n' },
      ]),
    ).rejects.toThrow(/Invalid agent file path/);

    await expect(
      generateAgentFiles(directory, [
        { path: 'AGENTS.md', kind: 'instructions', content: '# One\n' },
        { path: 'AGENTS.md', kind: 'skill', content: '# Two\n' },
      ]),
    ).rejects.toThrow(/Duplicate agent file path/);
  });

  it('rejects relative or missing project folders', async () => {
    await expect(generateAgentFiles('relative/folder', files)).rejects.toThrow(/absolute/);

    const directory = await temporaryDirectory();
    await expect(generateAgentFiles(join(directory, 'missing'), files)).rejects.toThrow(
      /does not exist/,
    );
  });
});
