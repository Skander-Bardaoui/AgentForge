import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_REMOTE_CATALOG_URL } from '@shared/constants';
import { SettingsStore, SettingsValidationError, defaultSettings } from './settings';

vi.mock('electron', () => ({
  app: {
    getPath: () => tmpdir(),
  },
}));

const temporaryDirectories: string[] = [];

async function createStore(): Promise<{ directory: string; store: SettingsStore }> {
  const directory = await mkdtemp(join(tmpdir(), 'agentforge-settings-'));
  temporaryDirectories.push(directory);
  return { directory, store: new SettingsStore(directory) };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe('SettingsStore', () => {
  it('returns defaults when no settings file exists', async () => {
    const { store } = await createStore();

    await expect(store.get()).resolves.toEqual(defaultSettings());
    expect(defaultSettings()).toEqual({
      theme: 'system',
      language: 'en',
      defaultProjectsFolder: null,
      remoteCatalogUrl: DEFAULT_REMOTE_CATALOG_URL,
    });
  });

  it('persists a partial update and normalizes GitHub repository URLs', async () => {
    const { directory, store } = await createStore();

    const updated = await store.update({
      language: 'fr',
      theme: 'dark',
      defaultProjectsFolder: '/projects',
      remoteCatalogUrl: 'https://www.github.com/AgentForge-Dev/Catalog.git/',
    });

    expect(updated).toEqual({
      theme: 'dark',
      language: 'fr',
      defaultProjectsFolder: '/projects',
      remoteCatalogUrl: 'https://github.com/AgentForge-Dev/Catalog',
    });

    const raw = JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(raw).toEqual(updated);
    await expect(store.get()).resolves.toEqual(updated);
  });

  it('serializes concurrent updates without losing fields', async () => {
    const { store } = await createStore();

    await Promise.all([store.update({ language: 'de' }), store.update({ theme: 'light' })]);

    await expect(store.get()).resolves.toMatchObject({
      language: 'de',
      theme: 'light',
    });
  });

  it('rejects invalid catalog URLs and leaves the stored settings intact', async () => {
    const { directory, store } = await createStore();
    await store.update({ language: 'es' });

    await expect(
      store.update({ remoteCatalogUrl: 'https://example.com/owner/repo' }),
    ).rejects.toThrow(SettingsValidationError);

    expect(await store.get()).toMatchObject({
      language: 'es',
      remoteCatalogUrl: DEFAULT_REMOTE_CATALOG_URL,
    });
    expect(await readFile(join(directory, 'settings.json'), 'utf8')).not.toContain('example.com');
  });

  it('rejects relative project folders and unknown fields', async () => {
    const { store } = await createStore();

    await expect(store.update({ defaultProjectsFolder: 'relative/path' })).rejects.toThrow(
      SettingsValidationError,
    );
    await expect(store.update({ unexpected: true })).rejects.toThrow(SettingsValidationError);
    await expect(store.update({})).rejects.toThrow(SettingsValidationError);
  });

  it('rejects malformed settings files', async () => {
    const { directory, store } = await createStore();
    await writeFile(join(directory, 'settings.json'), '{"theme":"neon"}', 'utf8');

    await expect(store.get()).rejects.toThrow(SettingsValidationError);
  });
});
