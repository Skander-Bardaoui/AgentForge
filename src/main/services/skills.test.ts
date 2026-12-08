import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogLoader } from './catalog';
import {
  parseCustomSkillInput,
  parseUpdateCustomSkillInput,
  SkillValidationError,
  SkillsStore,
} from './skills';

vi.mock('electron', () => ({
  app: {
    getAppPath: () => process.cwd(),
    getPath: () => tmpdir(),
  },
}));

const temporaryDirectories: string[] = [];
let rootDir: string;
let store: SkillsStore;

beforeEach(async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'agentforge-skills-'));
  temporaryDirectories.push(rootDir);
  store = new SkillsStore(rootDir, new CatalogLoader(resolve('catalog')));
});

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function readIndex(): Promise<{
  version: number;
  customSkills: { id: string; frameworkId: string }[];
  disabled: string[];
}> {
  return JSON.parse(await readFile(join(rootDir, 'index.json'), 'utf8')) as {
    version: number;
    customSkills: { id: string; frameworkId: string }[];
    disabled: string[];
  };
}

function skillFile(frameworkId: string, skillId: string): string {
  return join(rootDir, frameworkId, skillId, 'SKILL.md');
}

async function createReviewSkill(): Promise<void> {
  await store.create({
    frameworkId: 'react',
    name: 'React review',
    description: 'Review components for accessibility and testability.',
    content: '# Review checklist\n\n- Prefer semantic markup.\n',
  });
}

describe('custom skill validation', () => {
  it('accepts a valid input and trims text fields', () => {
    const parsed = parseCustomSkillInput({
      frameworkId: 'react',
      name: '  React review  ',
      description: '  Review components.  ',
      content: '  # Review  ',
    });

    expect(parsed).toEqual({
      frameworkId: 'react',
      name: 'React review',
      description: 'Review components.',
      content: '# Review',
    });
  });

  it('rejects empty fields, invalid ids, and unknown properties', () => {
    expect(() =>
      parseCustomSkillInput({
        frameworkId: 'React',
        name: 'Skill',
        description: '',
        content: '# Body',
      }),
    ).toThrow(SkillValidationError);

    expect(() =>
      parseCustomSkillInput({
        frameworkId: 'react',
        name: '   ',
        description: 'Description',
        content: '# Body',
      }),
    ).toThrow(/name/);

    expect(() =>
      parseCustomSkillInput({
        frameworkId: 'react',
        name: 'Skill',
        description: 'Description',
        content: '# Body',
        enabled: false,
      }),
    ).toThrow(SkillValidationError);

    expect(() =>
      parseUpdateCustomSkillInput({
        id: 'skill',
        frameworkId: 'react',
        name: 'Skill',
        description: 'Description',
        content: '# Body',
      }),
    ).toThrow(/originalFrameworkId/);
  });

  it('rejects names that cannot produce a kebab-case id and inline frontmatter', async () => {
    await expect(
      store.create({
        frameworkId: 'react',
        name: '!!!',
        description: 'Description',
        content: '# Body',
      }),
    ).rejects.toThrow(/at least one letter or number/);

    await expect(
      store.create({
        frameworkId: 'react',
        name: 'React review',
        description: 'Description',
        content: '---\nname: React review\ndescription: Description\n---\n\n# Body',
      }),
    ).rejects.toThrow(/without frontmatter/);
  });

  it('validates every custom SKILL.md when listing', async () => {
    await createReviewSkill();
    await writeFile(skillFile('react', 'react-review'), '# Missing frontmatter\n', 'utf8');

    await expect(store.list('react')).rejects.toThrow(/frontmatter/);

    await writeFile(
      skillFile('react', 'react-review'),
      '---\nname: React review\n---\n\n# Body\n',
      'utf8',
    );
    await expect(store.list('react')).rejects.toThrow(/description/);
  });

  it('rejects a malformed skills index', async () => {
    await writeFile(
      join(rootDir, 'index.json'),
      JSON.stringify({
        version: 1,
        customSkills: [{ id: 'React_Review', frameworkId: 'react' }],
        disabled: [],
      }),
      'utf8',
    );

    await expect(store.list('react')).rejects.toThrow(/Invalid skills index/);
  });
});

describe('skills CRUD', () => {
  it('lists catalog skills and creates a custom SKILL.md with an index entry', async () => {
    const catalogSkills = await store.list('react');

    expect(catalogSkills.map((skill) => skill.id)).toEqual([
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
    expect(catalogSkills.every((skill) => skill.enabled)).toBe(true);
    expect(catalogSkills.every((skill) => skill.source === 'catalog')).toBe(true);

    const created = await store.create({
      frameworkId: 'react',
      name: 'React review',
      description: 'Review components for accessibility and testability.',
      content: '# Review checklist\n\n- Prefer semantic markup.\n',
    });

    expect(created).toMatchObject({
      id: 'react-review',
      name: 'React review',
      frameworkId: 'react',
      frameworkName: 'React',
      source: 'custom',
      tags: ['custom'],
      enabled: true,
    });

    const skills = await store.list('react');
    expect(skills).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'react-review', source: 'custom', enabled: true }),
      ]),
    );

    const index = await readIndex();
    expect(index.customSkills).toEqual([{ id: 'react-review', frameworkId: 'react' }]);

    const content = await readFile(skillFile('react', 'react-review'), 'utf8');
    expect(content).toContain('name: React review');
    expect(content).toContain('description: Review components for accessibility and testability.');
    expect(content).toContain('# Review checklist');

    const detail = await store.get('react', 'react-review');
    expect(detail).toMatchObject({
      id: 'react-review',
      content: '# Review checklist\n\n- Prefer semantic markup.',
    });
  });

  it('rejects duplicate custom skill ids for the same framework', async () => {
    await createReviewSkill();

    await expect(
      store.create({
        frameworkId: 'react',
        name: 'React review',
        description: 'Another description.',
        content: '# Other body',
      }),
    ).rejects.toThrow(/already exists/);
  });

  it('updates content and can move a custom skill to another framework', async () => {
    await createReviewSkill();

    const updated = await store.update({
      id: 'react-review',
      originalFrameworkId: 'react',
      frameworkId: 'react',
      name: 'React component review',
      description: 'Review components before review handoff.',
      content: '# Updated checklist\n',
    });

    expect(updated).toMatchObject({
      id: 'react-review',
      name: 'React component review',
      frameworkId: 'react',
    });
    expect((await store.get('react', 'react-review'))?.content).toBe('# Updated checklist');

    await store.setEnabled('react', 'react-review', 'custom', false);

    const moved = await store.update({
      id: 'react-review',
      originalFrameworkId: 'react',
      frameworkId: 'angular',
      name: 'Angular component review',
      description: 'Review Angular components.',
      content: '# Angular checklist\n',
    });

    expect(moved).toMatchObject({
      frameworkId: 'angular',
      frameworkName: 'Angular',
      enabled: false,
    });
    expect((await readIndex()).customSkills).toEqual([
      { id: 'react-review', frameworkId: 'angular' },
    ]);
    await expect(access(skillFile('react', 'react-review'))).rejects.toBeTruthy();
    expect(await readFile(skillFile('angular', 'react-review'), 'utf8')).toContain(
      '# Angular checklist',
    );
  });

  it('persists enable and disable toggles for catalog and custom skills', async () => {
    await createReviewSkill();

    const disabled = await store.setEnabled('react', 'architecture', 'catalog', false);

    expect(disabled).toMatchObject({ id: 'architecture', enabled: false });
    expect((await readIndex()).disabled).toEqual(['react::architecture']);

    const catalogSkills = await store.list('react');
    expect(catalogSkills.find((skill) => skill.id === 'architecture')?.enabled).toBe(false);

    const disabledCustom = await store.setEnabled('react', 'react-review', 'custom', false);

    expect(disabledCustom.enabled).toBe(false);
    expect((await readIndex()).disabled.sort()).toEqual([
      'react::architecture',
      'react::react-review',
    ]);

    const enabled = await store.setEnabled('react', 'architecture', 'catalog', true);

    expect(enabled.enabled).toBe(true);
    expect((await readIndex()).disabled).toEqual(['react::react-review']);
  });

  it('deletes custom skills but never catalog skills', async () => {
    await createReviewSkill();

    expect(await store.remove('react', 'architecture')).toBe(false);
    expect(await store.remove('react', 'react-review')).toBe(true);
    await expect(access(skillFile('react', 'react-review'))).rejects.toBeTruthy();
    expect((await readIndex()).customSkills).toEqual([]);
    expect((await store.list('react')).some((skill) => skill.id === 'react-review')).toBe(false);
  });
});

describe('shared agent skills', () => {
  it('lists agent skills once and keeps one global enable state', async () => {
    const all = await store.list();
    const agentSkills = all.filter((skill) => skill.frameworkId === 'agent');

    expect(agentSkills.map((skill) => skill.id)).toEqual([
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
    expect(agentSkills.every((skill) => skill.frameworkName === 'All frameworks')).toBe(true);
    expect(agentSkills.every((skill) => skill.tags.includes('agent'))).toBe(true);
    expect(all.filter((skill) => skill.frameworkId === 'react')).toHaveLength(10);
    expect((await store.list('react')).some((skill) => skill.frameworkId === 'agent')).toBe(false);

    const disabled = await store.setEnabled('agent', 'agent-testing', 'catalog', false);

    expect(disabled).toMatchObject({
      id: 'agent-testing',
      frameworkId: 'agent',
      frameworkName: 'All frameworks',
      enabled: false,
    });
    expect((await readIndex()).disabled).toEqual(['agent::agent-testing']);
    expect((await store.list('agent')).find((skill) => skill.id === 'agent-testing')?.enabled).toBe(
      false,
    );

    const detail = await store.get('agent', 'agent-planning');
    expect(detail?.content).toContain('## When to use this skill');

    await expect(store.setEnabled('agent', 'missing-skill', 'catalog', true)).rejects.toThrow(
      /not found/,
    );
    await expect(store.setEnabled('agent', 'agent-testing', 'custom', true)).rejects.toThrow(
      /specific framework/,
    );
  });

  it('rejects custom skills for the shared group', async () => {
    await expect(
      store.create({
        frameworkId: 'agent',
        name: 'Agent rule',
        description: 'Shared group description.',
        content: '# Body',
      }),
    ).rejects.toThrow(/was not found/);
  });
});
