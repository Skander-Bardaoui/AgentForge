import type { Dirent } from 'node:fs';
import { existsSync } from 'node:fs';
import { access, readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { app } from 'electron';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { AGENT_SKILLS_FRAMEWORK_ID } from '@shared/constants';
import type { FrameworkManifest } from '@shared/types';
import { parseSkillFile, SkillFileError } from './skill-file';

const MANIFEST_FILE = 'manifest.yaml';
const CONTEXT_FILE = 'context.md';
const SKILLS_DIRECTORY = 'skills';
const SHARED_SKILLS_DIRECTORY = AGENT_SKILLS_FRAMEWORK_ID;
const SKILL_FILE = 'SKILL.md';
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VARIABLE_NAME = /^[a-zA-Z][a-zA-Z0-9]*$/;
const PLACEHOLDER = /\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/g;

const installCommandsSchema = z.strictObject({
  windows: z.string().trim().min(1),
  macos: z.string().trim().min(1),
  linux: z.string().trim().min(1),
});

const platformCheckCommandsSchema = z
  .strictObject({
    windows: z.string().trim().min(1).optional(),
    macos: z.string().trim().min(1).optional(),
    linux: z.string().trim().min(1).optional(),
  })
  .refine((value) => Object.values(value).some(Boolean), {
    message: 'Provide at least one platform-specific check command.',
  });

const requirementSchema = z
  .strictObject({
    id: z.string().regex(KEBAB_CASE, 'Use kebab-case for requirement IDs.'),
    name: z.string().trim().min(1),
    minVersion: z.string().trim().min(1),
    checkCommand: z.string().trim().min(1),
    checkCommands: platformCheckCommandsSchema.optional(),
    versionRegex: z
      .string()
      .trim()
      .min(1)
      .refine((value) => {
        try {
          new RegExp(value);
          return true;
        } catch {
          return false;
        }
      }, 'versionRegex must be a valid regular expression.'),
    install: installCommandsSchema,
  })
  .strict();

const scaffoldVariableSchema = z
  .strictObject({
    name: z.string().regex(VARIABLE_NAME, 'Use a camelCase identifier for the variable.'),
    description: z.string().trim().min(1),
    default: z.string().optional(),
    required: z.boolean().optional(),
  })
  .strict();

const scaffoldSchema = z
  .strictObject({
    command: z.string().trim().min(1),
    variables: z.array(scaffoldVariableSchema),
    createProjectDirectory: z.boolean().optional(),
  })
  .strict()
  .superRefine((scaffold, context) => {
    const names = new Set<string>();

    for (const [index, variable] of scaffold.variables.entries()) {
      if (names.has(variable.name)) {
        context.addIssue({
          code: 'custom',
          message: `Duplicate scaffold variable "${variable.name}".`,
          path: ['variables', index, 'name'],
        });
      }

      names.add(variable.name);
    }

    for (const match of scaffold.command.matchAll(PLACEHOLDER)) {
      const name = match[1];

      if (name && !names.has(name)) {
        context.addIssue({
          code: 'custom',
          message: `Scaffold command references undefined variable "${name}".`,
          path: ['command'],
        });
      }
    }
  });

const docLinkSchema = z
  .strictObject({
    title: z.string().trim().min(1),
    url: z.url(),
  })
  .strict();

const frameworkManifestSchema = z
  .strictObject({
    id: z.string().regex(KEBAB_CASE, 'Use kebab-case for framework IDs.'),
    name: z.string().trim().min(1),
    description: z.string().trim().min(1),
    category: z.enum(['backend', 'frontend', 'fullstack']),
    language: z.string().trim().min(1),
    logo: z.string().trim().min(1),
    recommendedVersion: z.string().trim().min(1),
    requirements: z.array(requirementSchema).min(1),
    scaffold: scaffoldSchema,
    docs: z.array(docLinkSchema).min(1),
  })
  .strict()
  .superRefine((manifest, context) => {
    const requirementIds = new Set<string>();

    for (const [index, requirement] of manifest.requirements.entries()) {
      if (requirementIds.has(requirement.id)) {
        context.addIssue({
          code: 'custom',
          message: `Duplicate requirement ID "${requirement.id}".`,
          path: ['requirements', index, 'id'],
        });
      }

      requirementIds.add(requirement.id);
    }
  });

export interface CatalogSkill {
  id: string;
  name: string;
  description: string;
  content: string;
}

export interface FrameworkAgentContext {
  frameworkId: string;
  context: string;
  skills: CatalogSkill[];
}

export class CatalogLoadError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CatalogLoadError';
  }
}

export class CatalogValidationError extends CatalogLoadError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CatalogValidationError';
  }
}

export function isFrameworkId(value: unknown): value is string {
  return typeof value === 'string' && KEBAB_CASE.test(value);
}

function formatValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function readManifest(manifestPath: string): Promise<FrameworkManifest> {
  let source: string;

  try {
    source = await readFile(manifestPath, 'utf8');
  } catch (error) {
    throw new CatalogLoadError(`Unable to read manifest at ${manifestPath}.`, { cause: error });
  }

  let document: unknown;

  try {
    document = parseYaml(source);
  } catch (error) {
    throw new CatalogValidationError(`Invalid YAML at ${manifestPath}.`, { cause: error });
  }

  const result = frameworkManifestSchema.safeParse(document);

  if (!result.success) {
    throw new CatalogValidationError(
      `Invalid framework manifest at ${manifestPath}: ${formatValidationError(result.error)}`,
    );
  }

  return result.data;
}

function readSkillMetadata(
  content: string,
  skillPath: string,
): { name: string; description: string } {
  try {
    const parts = parseSkillFile(content, skillPath);
    return { name: parts.name, description: parts.description };
  } catch (error) {
    if (error instanceof SkillFileError) {
      throw new CatalogValidationError(error.message, { cause: error });
    }

    throw error;
  }
}

async function readSkillsDirectory(skillsDir: string): Promise<CatalogSkill[]> {
  let entries: Dirent[];

  try {
    entries = await readdir(skillsDir, { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code === 'ENOENT') {
      entries = [];
    } else {
      throw new CatalogLoadError(`Unable to read skills at ${skillsDir}.`, { cause: error });
    }
  }

  const skills: CatalogSkill[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || !KEBAB_CASE.test(entry.name)) {
      continue;
    }

    const skillPath = join(skillsDir, entry.name, SKILL_FILE);

    if (!(await fileExists(skillPath))) {
      continue;
    }

    let content: string;

    try {
      content = await readFile(skillPath, 'utf8');
    } catch (error) {
      throw new CatalogLoadError(`Unable to read skill at ${skillPath}.`, { cause: error });
    }

    const metadata = readSkillMetadata(content, skillPath);

    skills.push({
      id: entry.name,
      name: metadata.name,
      description: metadata.description,
      content,
    });
  }

  skills.sort((left, right) => left.id.localeCompare(right.id));
  return skills;
}

// Manifests are declarative data; this loader never executes their command strings.
export class CatalogLoader {
  private cache: Promise<FrameworkManifest[]> | null = null;
  private agentSkillsCache: Promise<CatalogSkill[]> | null = null;
  private readonly contextCache = new Map<string, Promise<FrameworkAgentContext>>();

  constructor(private readonly catalogDir: string) {}

  listFrameworks(): Promise<FrameworkManifest[]> {
    if (!this.cache) {
      this.cache = this.loadAll().catch((error: unknown) => {
        this.cache = null;
        throw error;
      });
    }

    return this.cache;
  }

  async getFramework(id: string): Promise<FrameworkManifest | null> {
    const frameworks = await this.listFrameworks();
    return frameworks.find((framework) => framework.id === id) ?? null;
  }

  getAgentSkills(): Promise<CatalogSkill[]> {
    if (!this.agentSkillsCache) {
      const skillsDir = join(this.catalogDir, SHARED_SKILLS_DIRECTORY, SKILLS_DIRECTORY);

      this.agentSkillsCache = readSkillsDirectory(skillsDir).catch((error: unknown) => {
        this.agentSkillsCache = null;
        throw error;
      });
    }

    return this.agentSkillsCache;
  }

  getAgentContext(id: string): Promise<FrameworkAgentContext> {
    const cached = this.contextCache.get(id);

    if (cached) {
      return cached;
    }

    const pending = this.readAgentContext(id).catch((error: unknown) => {
      this.contextCache.delete(id);
      throw error;
    });

    this.contextCache.set(id, pending);
    return pending;
  }

  private async readAgentContext(id: string): Promise<FrameworkAgentContext> {
    if (!KEBAB_CASE.test(id)) {
      throw new CatalogLoadError(`Invalid framework ID "${id}".`);
    }

    const framework = await this.getFramework(id);

    if (!framework) {
      throw new CatalogLoadError(`Framework "${id}" was not found in the catalog.`);
    }

    const frameworkDir = join(this.catalogDir, id);
    const contextPath = join(frameworkDir, CONTEXT_FILE);
    let context: string;

    try {
      context = await readFile(contextPath, 'utf8');
    } catch (error) {
      throw new CatalogLoadError(`Unable to read framework context at ${contextPath}.`, {
        cause: error,
      });
    }

    const skills = await readSkillsDirectory(join(frameworkDir, SKILLS_DIRECTORY));

    return { frameworkId: id, context, skills };
  }

  private async loadAll(): Promise<FrameworkManifest[]> {
    let entries: Dirent[];

    try {
      entries = await readdir(this.catalogDir, { withFileTypes: true });
    } catch (error) {
      throw new CatalogLoadError(`Unable to read catalog directory at ${this.catalogDir}.`, {
        cause: error,
      });
    }

    const frameworks: FrameworkManifest[] = [];
    const seenIds = new Set<string>();

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const manifestPath = join(this.catalogDir, entry.name, MANIFEST_FILE);

      if (!(await fileExists(manifestPath))) {
        continue;
      }

      const manifest = await readManifest(manifestPath);

      if (manifest.id !== entry.name) {
        throw new CatalogValidationError(
          `Framework ID "${manifest.id}" must match its directory name "${entry.name}" at ${manifestPath}.`,
        );
      }

      if (seenIds.has(manifest.id)) {
        throw new CatalogValidationError(`Duplicate framework ID "${manifest.id}".`);
      }

      seenIds.add(manifest.id);
      frameworks.push(manifest);
    }

    return frameworks.sort((left, right) => left.id.localeCompare(right.id));
  }
}

let defaultLoader: CatalogLoader | null = null;

function getCatalogOverride(): string | null {
  const override = process.env.AGENTFORGE_CATALOG_DIR;
  return override ? resolve(override) : null;
}

export function getBundledCatalogDir(): string {
  return getCatalogOverride() ?? resolve(app.getAppPath(), 'catalog');
}

function getUserCatalogDir(): string | null {
  try {
    return join(app.getPath('userData'), 'catalog');
  } catch {
    return null;
  }
}

export function getActiveCatalogDir(): string {
  const override = getCatalogOverride();

  if (override) {
    return override;
  }

  const userCatalogDir = getUserCatalogDir();
  return userCatalogDir && existsSync(userCatalogDir) ? userCatalogDir : getBundledCatalogDir();
}

function getDefaultLoader(): CatalogLoader {
  if (!defaultLoader) {
    defaultLoader = new CatalogLoader(getActiveCatalogDir());
  }

  return defaultLoader;
}

export function getCatalogLoader(): CatalogLoader {
  return getDefaultLoader();
}

export function refreshCatalogLoader(): void {
  defaultLoader = null;
}

export function listFrameworks(): Promise<FrameworkManifest[]> {
  return getCatalogLoader().listFrameworks();
}

export function getFramework(id: string): Promise<FrameworkManifest | null> {
  return getCatalogLoader().getFramework(id);
}

export function getFrameworkAgentContext(id: string): Promise<FrameworkAgentContext> {
  return getCatalogLoader().getAgentContext(id);
}

export function getAgentCatalogSkills(): Promise<CatalogSkill[]> {
  return getCatalogLoader().getAgentSkills();
}
