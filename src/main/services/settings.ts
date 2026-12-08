import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { app } from 'electron';
import { z } from 'zod';
import { APP_LANGUAGES, DEFAULT_REMOTE_CATALOG_URL, THEME_SOURCES } from '@shared/constants';
import type { AppSettings } from '@shared/types';
import { formatZodIssues } from './skill-file';

const SETTINGS_FILE = 'settings.json';
const MAX_PATH_LENGTH = 4096;
const MAX_URL_LENGTH = 2048;
const GITHUB_SEGMENT = /^[A-Za-z0-9_.-]+$/;

export class SettingsValidationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SettingsValidationError';
  }
}

export function defaultSettings(): AppSettings {
  return {
    theme: 'system',
    language: 'en',
    defaultProjectsFolder: null,
    remoteCatalogUrl: DEFAULT_REMOTE_CATALOG_URL,
  };
}

function normalizeGitHubRepositoryUrl(value: string): string | null {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (
    url.protocol !== 'https:' ||
    (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') ||
    url.port.length > 0 ||
    url.username.length > 0 ||
    url.password.length > 0 ||
    url.search.length > 0 ||
    url.hash.length > 0
  ) {
    return null;
  }

  const segments = url.pathname.split('/').filter((segment) => segment.length > 0);

  if (segments.length !== 2) {
    return null;
  }

  const owner = segments[0] ?? '';
  const repository = (segments[1] ?? '').replace(/\.git$/i, '');

  if (!GITHUB_SEGMENT.test(owner) || !GITHUB_SEGMENT.test(repository)) {
    return null;
  }

  return `https://github.com/${owner}/${repository}`;
}

const remoteCatalogUrlSchema = z
  .string()
  .trim()
  .max(MAX_URL_LENGTH, 'The catalog URL is too long.')
  .superRefine((value, context) => {
    if (!normalizeGitHubRepositoryUrl(value)) {
      context.addIssue({
        code: 'custom',
        message: 'Use an HTTPS GitHub repository URL such as https://github.com/owner/repo.',
      });
    }
  })
  .transform((value) => normalizeGitHubRepositoryUrl(value) ?? value);

const defaultProjectsFolderSchema = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (value === null) {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine(
    (value) =>
      value === null ||
      (value.length <= MAX_PATH_LENGTH && !value.includes('\0') && isAbsolute(value)),
    'Use an absolute folder path.',
  );

const settingsSchema = z
  .strictObject({
    theme: z.enum(THEME_SOURCES),
    language: z.enum(APP_LANGUAGES),
    defaultProjectsFolder: defaultProjectsFolderSchema,
    remoteCatalogUrl: remoteCatalogUrlSchema,
  })
  .strict();

const settingsPatchSchema = settingsSchema
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Provide at least one setting to update.');

function parseSettings(value: unknown): AppSettings {
  const result = settingsSchema.safeParse(value);

  if (!result.success) {
    throw new SettingsValidationError(`Invalid settings: ${formatZodIssues(result.error)}.`);
  }

  return result.data;
}

function parseSettingsPatch(value: unknown): Partial<AppSettings> {
  const result = settingsPatchSchema.safeParse(value);

  if (!result.success) {
    throw new SettingsValidationError(`Invalid settings update: ${formatZodIssues(result.error)}.`);
  }

  return result.data;
}

// Settings are persisted as JSON under the Electron user data directory.
export class SettingsStore {
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly rootDir: string) {}

  async get(): Promise<AppSettings> {
    let source: string;

    try {
      source = await readFile(this.filePath(), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return defaultSettings();
      }

      throw new SettingsValidationError('Unable to read the settings file.', { cause: error });
    }

    let document: unknown;

    try {
      document = JSON.parse(source);
    } catch (error) {
      throw new SettingsValidationError('The settings file is not valid JSON.', { cause: error });
    }

    return parseSettings(document);
  }

  update(value: unknown): Promise<AppSettings> {
    const task = this.writeChain.then(() => this.applyUpdate(value));

    this.writeChain = task.then(
      () => undefined,
      () => undefined,
    );

    return task;
  }

  private async applyUpdate(value: unknown): Promise<AppSettings> {
    const patch = parseSettingsPatch(value);
    const current = await this.get();
    const next = parseSettings({ ...current, ...patch });

    await mkdir(this.rootDir, { recursive: true });
    const temporaryPath = `${this.filePath()}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    await rename(temporaryPath, this.filePath());

    return next;
  }

  private filePath(): string {
    return join(this.rootDir, SETTINGS_FILE);
  }
}

let defaultStore: SettingsStore | null = null;

export function getSettingsStore(): SettingsStore {
  if (!defaultStore) {
    defaultStore = new SettingsStore(app.getPath('userData'));
  }

  return defaultStore;
}

export function getAppSettings(): Promise<AppSettings> {
  return getSettingsStore().get();
}

export function updateAppSettings(patch: unknown): Promise<AppSettings> {
  return getSettingsStore().update(patch);
}
