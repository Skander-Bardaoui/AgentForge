import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { app } from 'electron';
import { z } from 'zod';
import { AGENT_SKILLS_FRAMEWORK_ID, AGENT_SKILLS_FRAMEWORK_NAME } from '@shared/constants';
import type {
  CustomSkillInput,
  FrameworkManifest,
  SkillDetail,
  SkillSource,
  SkillSummary,
  UpdateCustomSkillInput,
} from '@shared/types';
import { getCatalogLoader, isFrameworkId, type CatalogLoader, type CatalogSkill } from './catalog';
import {
  formatZodIssues,
  parseSkillFile,
  serializeSkillFile,
  SkillFileError,
  SKILL_FRONTMATTER_PATTERN,
} from './skill-file';

const INDEX_FILE = 'index.json';
const SKILL_FILE = 'SKILL.md';
const INDEX_VERSION = 1;
const CUSTOM_TAG = 'custom';
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SKILL_KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*::[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SKILL_NAME = 80;
const MAX_SKILL_DESCRIPTION = 500;
const MAX_SKILL_CONTENT = 1_000_000;

const frameworkIdSchema = z.string().regex(KEBAB_CASE, 'Use kebab-case for framework IDs.');
const skillIdSchema = z.string().regex(KEBAB_CASE, 'Use kebab-case for skill IDs.');
const skillNameSchema = z
  .string()
  .trim()
  .min(1, 'Skill name is required.')
  .max(MAX_SKILL_NAME, `Skill name must be at most ${MAX_SKILL_NAME} characters.`);
const skillDescriptionSchema = z
  .string()
  .trim()
  .min(1, 'Skill description is required.')
  .max(
    MAX_SKILL_DESCRIPTION,
    `Skill description must be at most ${MAX_SKILL_DESCRIPTION} characters.`,
  );
const skillContentSchema = z
  .string()
  .trim()
  .min(1, 'Skill instructions are required.')
  .max(MAX_SKILL_CONTENT, 'Skill instructions are too large.');

export const customSkillInputSchema = z.strictObject({
  frameworkId: frameworkIdSchema,
  name: skillNameSchema,
  description: skillDescriptionSchema,
  content: skillContentSchema,
});

export const updateCustomSkillInputSchema = z.strictObject({
  id: skillIdSchema,
  originalFrameworkId: frameworkIdSchema,
  frameworkId: frameworkIdSchema,
  name: skillNameSchema,
  description: skillDescriptionSchema,
  content: skillContentSchema,
});

export const skillSourceSchema = z.enum(['catalog', 'custom']);

const customSkillEntrySchema = z.strictObject({
  id: skillIdSchema,
  frameworkId: frameworkIdSchema,
});

const skillsIndexSchema = z
  .strictObject({
    version: z.literal(INDEX_VERSION),
    customSkills: z.array(customSkillEntrySchema),
    disabled: z.array(z.string().regex(SKILL_KEY, 'Invalid disabled skill key.')),
  })
  .superRefine((index, context) => {
    const seen = new Set<string>();

    for (const [position, entry] of index.customSkills.entries()) {
      const key = skillKey(entry.frameworkId, entry.id);

      if (seen.has(key)) {
        context.addIssue({
          code: 'custom',
          message: `Duplicate custom skill "${entry.id}" for framework "${entry.frameworkId}".`,
          path: ['customSkills', position],
        });
      }

      seen.add(key);
    }
  });

type SkillsIndex = z.infer<typeof skillsIndexSchema>;

export interface FrameworkSkillRecord {
  id: string;
  name: string;
  description: string;
  content: string;
  frameworkId: string;
  frameworkName: string;
  source: SkillSource;
  tags: string[];
  enabled: boolean;
}

export class SkillValidationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SkillValidationError';
  }
}

function skillKey(frameworkId: string, skillId: string): string {
  return `${frameworkId}::${skillId}`;
}

function emptyIndex(): SkillsIndex {
  return { version: INDEX_VERSION, customSkills: [], disabled: [] };
}

function isSkillId(value: unknown): value is string {
  return typeof value === 'string' && KEBAB_CASE.test(value);
}

function slugifyName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');

  if (slug.length === 0) {
    throw new SkillValidationError('The skill name must include at least one letter or number.');
  }

  return slug;
}

export function parseCustomSkillInput(value: unknown): CustomSkillInput {
  const result = customSkillInputSchema.safeParse(value);

  if (!result.success) {
    throw new SkillValidationError(`Invalid custom skill: ${formatZodIssues(result.error)}.`);
  }

  return result.data;
}

export function parseUpdateCustomSkillInput(value: unknown): UpdateCustomSkillInput {
  const result = updateCustomSkillInputSchema.safeParse(value);

  if (!result.success) {
    throw new SkillValidationError(
      `Invalid custom skill update: ${formatZodIssues(result.error)}.`,
    );
  }

  return result.data;
}

function parseSkillSource(value: unknown): SkillSource {
  const result = skillSourceSchema.safeParse(value);

  if (!result.success) {
    throw new TypeError('Invalid skill source.');
  }

  return result.data;
}

function toSummary(record: FrameworkSkillRecord): SkillSummary {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    frameworkId: record.frameworkId,
    frameworkName: record.frameworkName,
    source: record.source,
    tags: record.tags,
    enabled: record.enabled,
  };
}

function ensureBodyHasNoFrontmatter(content: string): void {
  if (SKILL_FRONTMATTER_PATTERN.test(content)) {
    throw new SkillValidationError(
      'Enter the Markdown instructions without frontmatter. AgentForge writes the name and description frontmatter for you.',
    );
  }
}

// Custom skills live under the Electron user data folder as an index plus SKILL.md files.
export class SkillsStore {
  constructor(
    private readonly rootDir: string,
    private readonly catalog: CatalogLoader = getCatalogLoader(),
  ) {}

  async list(frameworkId?: string): Promise<SkillSummary[]> {
    if (frameworkId === AGENT_SKILLS_FRAMEWORK_ID) {
      return (await this.readAgentRecords())
        .map(toSummary)
        .sort((left, right) => left.name.localeCompare(right.name));
    }

    if (frameworkId !== undefined) {
      const framework = await this.requireFramework(frameworkId);
      return (await this.readFrameworkRecords(framework))
        .map(toSummary)
        .sort((left, right) => left.name.localeCompare(right.name));
    }

    const frameworks = await this.catalog.listFrameworks();
    const records: FrameworkSkillRecord[] = [];

    for (const framework of frameworks) {
      records.push(...(await this.readFrameworkRecords(framework)));
    }

    records.push(...(await this.readAgentRecords()));

    return records.map(toSummary).sort((left, right) => {
      const frameworkOrder = left.frameworkName.localeCompare(right.frameworkName);
      return frameworkOrder !== 0 ? frameworkOrder : left.name.localeCompare(right.name);
    });
  }

  async get(frameworkId: string, skillId: string): Promise<SkillDetail | null> {
    if (!isFrameworkId(frameworkId)) {
      throw new TypeError('Invalid framework ID.');
    }

    if (!isSkillId(skillId)) {
      throw new TypeError('Invalid skill ID.');
    }

    let records: FrameworkSkillRecord[];

    if (frameworkId === AGENT_SKILLS_FRAMEWORK_ID) {
      records = await this.readAgentRecords();
    } else {
      const framework = await this.catalog.getFramework(frameworkId);

      if (!framework) {
        return null;
      }

      records = await this.readFrameworkRecords(framework);
    }

    const record = records.find((entry) => entry.id === skillId);

    if (!record) {
      return null;
    }

    let body: string;

    try {
      body = parseSkillFile(record.content, this.skillDescription(record)).body;
    } catch (error) {
      throw this.asValidationError(error);
    }

    return { ...toSummary(record), content: body };
  }

  async create(input: CustomSkillInput): Promise<SkillSummary> {
    const data = parseCustomSkillInput(input);
    ensureBodyHasNoFrontmatter(data.content);

    const framework = await this.requireFramework(data.frameworkId);
    const context = await this.catalog.getAgentContext(framework.id);
    const index = await this.readIndex();
    const skillId = slugifyName(data.name);

    if (this.hasSkillId(framework.id, skillId, context.skills, index.customSkills)) {
      throw new SkillValidationError(
        `A skill with the ID "${skillId}" already exists for ${framework.name}.`,
      );
    }

    const content = serializeSkillFile(data.name, data.description, data.content);
    this.assertSerializedSkill(content, data.frameworkId, skillId);

    await this.writeSkillFile(data.frameworkId, skillId, content);

    const nextIndex: SkillsIndex = {
      ...index,
      customSkills: [...index.customSkills, { id: skillId, frameworkId: data.frameworkId }],
      disabled: index.disabled.filter((key) => key !== skillKey(data.frameworkId, skillId)),
    };
    await this.writeIndex(nextIndex);

    return {
      id: skillId,
      name: data.name,
      description: data.description,
      frameworkId: framework.id,
      frameworkName: framework.name,
      source: 'custom',
      tags: [CUSTOM_TAG],
      enabled: true,
    };
  }

  async update(input: UpdateCustomSkillInput): Promise<SkillSummary> {
    const data = parseUpdateCustomSkillInput(input);
    ensureBodyHasNoFrontmatter(data.content);

    const framework = await this.requireFramework(data.frameworkId);
    const index = await this.readIndex();
    const entryPosition = index.customSkills.findIndex(
      (entry) => entry.id === data.id && entry.frameworkId === data.originalFrameworkId,
    );

    if (entryPosition === -1) {
      throw new SkillValidationError(`Custom skill "${data.id}" was not found.`);
    }

    const context = await this.catalog.getAgentContext(framework.id);
    const otherCustom = index.customSkills.filter((_entry, position) => position !== entryPosition);

    if (this.hasSkillId(framework.id, data.id, context.skills, otherCustom)) {
      throw new SkillValidationError(
        `A skill with the ID "${data.id}" already exists for ${framework.name}.`,
      );
    }

    const content = serializeSkillFile(data.name, data.description, data.content);
    this.assertSerializedSkill(content, data.frameworkId, data.id);

    await this.writeSkillFile(data.frameworkId, data.id, content);

    if (data.originalFrameworkId !== data.frameworkId) {
      await this.removeSkillDirectory(data.originalFrameworkId, data.id);
    }

    const disabled = new Set(index.disabled);
    const previousKey = skillKey(data.originalFrameworkId, data.id);
    const nextKey = skillKey(data.frameworkId, data.id);

    if (previousKey !== nextKey) {
      if (disabled.delete(previousKey)) {
        disabled.add(nextKey);
      }
    }

    const customSkills = index.customSkills.map((entry, position) =>
      position === entryPosition ? { id: entry.id, frameworkId: data.frameworkId } : entry,
    );

    await this.writeIndex({
      version: INDEX_VERSION,
      customSkills,
      disabled: [...disabled].sort(),
    });

    return {
      id: data.id,
      name: data.name,
      description: data.description,
      frameworkId: framework.id,
      frameworkName: framework.name,
      source: 'custom',
      tags: [CUSTOM_TAG],
      enabled: !disabled.has(nextKey),
    };
  }

  async remove(frameworkId: string, skillId: string): Promise<boolean> {
    if (!isFrameworkId(frameworkId)) {
      throw new TypeError('Invalid framework ID.');
    }

    if (!isSkillId(skillId)) {
      throw new TypeError('Invalid skill ID.');
    }

    const index = await this.readIndex();
    const entryPosition = index.customSkills.findIndex(
      (entry) => entry.id === skillId && entry.frameworkId === frameworkId,
    );

    if (entryPosition === -1) {
      return false;
    }

    await this.removeSkillDirectory(frameworkId, skillId);

    const nextIndex: SkillsIndex = {
      version: INDEX_VERSION,
      customSkills: index.customSkills.filter((_entry, position) => position !== entryPosition),
      disabled: index.disabled.filter((key) => key !== skillKey(frameworkId, skillId)),
    };
    await this.writeIndex(nextIndex);

    return true;
  }

  async setEnabled(
    frameworkId: string,
    skillId: string,
    source: SkillSource,
    enabled: boolean,
  ): Promise<SkillSummary> {
    if (!isFrameworkId(frameworkId)) {
      throw new TypeError('Invalid framework ID.');
    }

    if (!isSkillId(skillId)) {
      throw new TypeError('Invalid skill ID.');
    }

    if (typeof enabled !== 'boolean') {
      throw new TypeError('Invalid enabled state.');
    }

    const parsedSource = parseSkillSource(source);
    const index = await this.readIndex();
    const customEntry = index.customSkills.find(
      (entry) => entry.id === skillId && entry.frameworkId === frameworkId,
    );
    let catalogSkillIds: string[];

    if (frameworkId === AGENT_SKILLS_FRAMEWORK_ID) {
      if (parsedSource === 'custom') {
        throw new SkillValidationError('Custom skills must belong to a specific framework.');
      }

      catalogSkillIds = (await this.catalog.getAgentSkills()).map((skill) => skill.id);
    } else {
      await this.requireFramework(frameworkId);
      catalogSkillIds = (await this.catalog.getAgentContext(frameworkId)).skills.map(
        (skill) => skill.id,
      );
    }

    if (parsedSource === 'custom') {
      if (!customEntry) {
        throw new SkillValidationError(`Custom skill "${skillId}" was not found.`);
      }
    } else if (!catalogSkillIds.includes(skillId)) {
      throw new SkillValidationError(`Catalog skill "${skillId}" was not found.`);
    }

    const disabled = new Set(index.disabled);
    const key = skillKey(frameworkId, skillId);

    if (enabled) {
      disabled.delete(key);
    } else {
      disabled.add(key);
    }

    await this.writeIndex({
      version: INDEX_VERSION,
      customSkills: index.customSkills,
      disabled: [...disabled].sort(),
    });

    const detail = await this.get(frameworkId, skillId);

    if (!detail) {
      throw new SkillValidationError(`Skill "${skillId}" was not found.`);
    }

    return toSummary(detail);
  }

  async listFrameworkSkillRecords(frameworkId: string): Promise<FrameworkSkillRecord[]> {
    if (!isFrameworkId(frameworkId)) {
      throw new TypeError('Invalid framework ID.');
    }

    const framework = await this.requireFramework(frameworkId);
    return this.readFrameworkRecords(framework);
  }

  async listAgentSkillRecords(): Promise<FrameworkSkillRecord[]> {
    return this.readAgentRecords();
  }

  private async readAgentRecords(): Promise<FrameworkSkillRecord[]> {
    const skills = await this.catalog.getAgentSkills();
    const index = await this.readIndex();
    const disabled = new Set(index.disabled);

    return skills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      content: skill.content,
      frameworkId: AGENT_SKILLS_FRAMEWORK_ID,
      frameworkName: AGENT_SKILLS_FRAMEWORK_NAME,
      source: 'catalog',
      tags: [AGENT_SKILLS_FRAMEWORK_ID],
      enabled: !disabled.has(skillKey(AGENT_SKILLS_FRAMEWORK_ID, skill.id)),
    }));
  }

  private async requireFramework(frameworkId: string): Promise<FrameworkManifest> {
    const framework = await this.catalog.getFramework(frameworkId);

    if (!framework) {
      throw new SkillValidationError(`Framework "${frameworkId}" was not found in the catalog.`);
    }

    return framework;
  }

  private async readFrameworkRecords(
    framework: FrameworkManifest,
  ): Promise<FrameworkSkillRecord[]> {
    const context = await this.catalog.getAgentContext(framework.id);
    const index = await this.readIndex();
    const disabled = new Set(index.disabled);
    const records: FrameworkSkillRecord[] = context.skills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      content: skill.content,
      frameworkId: framework.id,
      frameworkName: framework.name,
      source: 'catalog',
      tags: [skill.id],
      enabled: !disabled.has(skillKey(framework.id, skill.id)),
    }));

    for (const entry of index.customSkills) {
      if (entry.frameworkId !== framework.id) {
        continue;
      }

      const content = await this.readSkillFile(framework.id, entry.id);
      const parts = this.parseSkillContent(content, framework.id, entry.id);

      records.push({
        id: entry.id,
        name: parts.name,
        description: parts.description,
        content,
        frameworkId: framework.id,
        frameworkName: framework.name,
        source: 'custom',
        tags: [CUSTOM_TAG],
        enabled: !disabled.has(skillKey(framework.id, entry.id)),
      });
    }

    const seen = new Set<string>();

    for (const record of records) {
      if (seen.has(record.id)) {
        throw new SkillValidationError(
          `Duplicate skill ID "${record.id}" for framework "${framework.id}".`,
        );
      }

      seen.add(record.id);
    }

    return records;
  }

  private hasSkillId(
    frameworkId: string,
    skillId: string,
    catalogSkills: readonly CatalogSkill[],
    customSkills: readonly { id: string; frameworkId: string }[],
  ): boolean {
    return (
      catalogSkills.some((skill) => skill.id === skillId) ||
      customSkills.some((entry) => entry.frameworkId === frameworkId && entry.id === skillId)
    );
  }

  private skillDescription(record: FrameworkSkillRecord): string {
    return `${record.frameworkId}/${record.id}/SKILL.md`;
  }

  private parseSkillContent(
    content: string,
    frameworkId: string,
    skillId: string,
  ): { name: string; description: string; body: string } {
    try {
      return parseSkillFile(content, `${frameworkId}/${skillId}/SKILL.md`);
    } catch (error) {
      throw this.asValidationError(error);
    }
  }

  private asValidationError(error: unknown): SkillValidationError {
    if (error instanceof SkillValidationError) {
      return error;
    }

    if (error instanceof SkillFileError) {
      return new SkillValidationError(error.message, { cause: error });
    }

    return new SkillValidationError(
      error instanceof Error ? error.message : 'Unable to read skill file.',
      { cause: error },
    );
  }

  private assertSerializedSkill(content: string, frameworkId: string, skillId: string): void {
    this.parseSkillContent(content, frameworkId, skillId);
  }

  private async readSkillFile(frameworkId: string, skillId: string): Promise<string> {
    try {
      return await readFile(this.skillFilePath(frameworkId, skillId), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new SkillValidationError(
          `Custom skill "${skillId}" is missing its SKILL.md file for framework "${frameworkId}".`,
        );
      }

      throw error;
    }
  }

  private async writeSkillFile(
    frameworkId: string,
    skillId: string,
    content: string,
  ): Promise<void> {
    const directory = this.skillDirectory(frameworkId, skillId);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, SKILL_FILE), content, 'utf8');
  }

  private async removeSkillDirectory(frameworkId: string, skillId: string): Promise<void> {
    await rm(this.skillDirectory(frameworkId, skillId), { recursive: true, force: true });
  }

  private skillDirectory(frameworkId: string, skillId: string): string {
    return join(this.rootDir, frameworkId, skillId);
  }

  private skillFilePath(frameworkId: string, skillId: string): string {
    return join(this.skillDirectory(frameworkId, skillId), SKILL_FILE);
  }

  private indexFilePath(): string {
    return join(this.rootDir, INDEX_FILE);
  }

  private async readIndex(): Promise<SkillsIndex> {
    let source: string;

    try {
      source = await readFile(this.indexFilePath(), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return emptyIndex();
      }

      throw error;
    }

    let document: unknown;

    try {
      document = JSON.parse(source);
    } catch (error) {
      throw new SkillValidationError('The skills index is not valid JSON.', { cause: error });
    }

    const result = skillsIndexSchema.safeParse(document);

    if (!result.success) {
      throw new SkillValidationError(`Invalid skills index: ${formatZodIssues(result.error)}.`);
    }

    return result.data;
  }

  private async writeIndex(index: SkillsIndex): Promise<void> {
    const validated = skillsIndexSchema.parse(index);
    await mkdir(this.rootDir, { recursive: true });
    await writeFile(this.indexFilePath(), `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
  }
}

let defaultStore: SkillsStore | null = null;

export function getSkillsStore(): SkillsStore {
  if (!defaultStore) {
    const override = process.env.AGENTFORGE_SKILLS_DIR;
    const rootDir = override ? resolve(override) : join(app.getPath('userData'), 'skills');
    defaultStore = new SkillsStore(rootDir);
  }

  return defaultStore;
}

export function listManagedSkills(frameworkId?: string): Promise<SkillSummary[]> {
  return getSkillsStore().list(frameworkId);
}

export function getManagedSkill(frameworkId: string, skillId: string): Promise<SkillDetail | null> {
  return getSkillsStore().get(frameworkId, skillId);
}

export function createCustomSkill(input: CustomSkillInput): Promise<SkillSummary> {
  return getSkillsStore().create(input);
}

export function updateCustomSkill(input: UpdateCustomSkillInput): Promise<SkillSummary> {
  return getSkillsStore().update(input);
}

export function removeCustomSkill(frameworkId: string, skillId: string): Promise<boolean> {
  return getSkillsStore().remove(frameworkId, skillId);
}

export function setSkillEnabled(
  frameworkId: string,
  skillId: string,
  source: SkillSource,
  enabled: boolean,
): Promise<SkillSummary> {
  return getSkillsStore().setEnabled(frameworkId, skillId, source, enabled);
}

export function listFrameworkSkillRecords(frameworkId: string): Promise<FrameworkSkillRecord[]> {
  return getSkillsStore().listFrameworkSkillRecords(frameworkId);
}

export function listAgentSkillRecords(): Promise<FrameworkSkillRecord[]> {
  return getSkillsStore().listAgentSkillRecords();
}
