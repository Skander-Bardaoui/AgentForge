import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogUpdateProgressEvent } from '@shared/types';
import { RemoteCatalogUpdater } from './remote-catalog';

vi.mock('electron', () => ({
  app: {
    getAppPath: () => process.cwd(),
    getPath: () => tmpdir(),
  },
}));

const REPOSITORY_URL = 'https://github.com/agentforge-dev/catalog';
const NOW = new Date('2026-12-07T11:42:00.000Z');

const MANIFEST = `id: test-framework
name: Test Framework
description: A fixture framework for remote catalog tests.
category: backend
language: TypeScript
logo: logo.svg
recommendedVersion: '1.0'
requirements:
  - id: node
    name: Node.js
    minVersion: '20.0.0'
    checkCommand: node --version
    versionRegex: '(\\d+\\.\\d+\\.\\d+)'
    install:
      windows: echo install
      macos: echo install
      linux: echo install
scaffold:
  command: 'npm create {{projectName}}'
  variables:
    - name: projectName
      description: Project name
      required: true
docs:
  - title: Documentation
    url: https://example.com/docs
`;

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(prefix: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

function createArchive(files: Record<string, string> = {}): Buffer {
  const entries: Record<string, Uint8Array> = {
    'repo-main/catalog/test-framework/manifest.yaml': strToU8(MANIFEST),
    'repo-main/catalog/test-framework/context.md': strToU8('# Test framework context\n'),
  };

  for (const [path, content] of Object.entries(files)) {
    entries[`repo-main/${path}`] = strToU8(content);
  }

  return Buffer.from(zipSync(entries));
}

function sha256(value: Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function responseWithText(text: string, status = 200): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => null },
    body: null,
    text: async () => text,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer,
  } as unknown as Response;
}

function responseWithArchive(archive: Buffer, status = 200): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => null },
    body: null,
    text: async () => '',
    arrayBuffer: async () =>
      archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength),
  } as unknown as Response;
}

function createFetch(archive: Buffer, checksum: string): typeof fetch {
  return vi.fn(async (input: string | URL) => {
    const url = String(input);

    if (url.endsWith('.zip')) {
      return responseWithArchive(archive);
    }

    if (url.endsWith('catalog.sha256')) {
      return responseWithText(checksum);
    }

    return responseWithText('not found', 404);
  }) as unknown as typeof fetch;
}

async function writeExistingCatalog(userDataDir: string): Promise<void> {
  const frameworkDirectory = join(userDataDir, 'catalog', 'old-framework');
  await mkdir(frameworkDirectory, { recursive: true });
  await writeFile(join(frameworkDirectory, 'marker.txt'), 'old catalog', 'utf8');
}

function createUpdater(
  userDataDir: string,
  fetchImpl: typeof fetch,
  overrides: Partial<ConstructorParameters<typeof RemoteCatalogUpdater>[0]> = {},
): RemoteCatalogUpdater {
  return new RemoteCatalogUpdater({
    userDataDir,
    bundledCatalogDir: join(userDataDir, 'bundled'),
    getRemoteCatalogUrl: async () => REPOSITORY_URL,
    fetchImpl,
    now: () => NOW,
    ...overrides,
  });
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe('RemoteCatalogUpdater', () => {
  it('rejects an archive whose checksum does not match and keeps the active catalog', async () => {
    const userDataDir = await createTemporaryDirectory('agentforge-remote-checksum-');
    await writeExistingCatalog(userDataDir);
    const archive = createArchive();
    const onCatalogChanged = vi.fn();
    const updater = createUpdater(userDataDir, createFetch(archive, 'b'.repeat(64)), {
      onCatalogChanged,
    });

    await expect(updater.update()).rejects.toThrow(/Checksum verification failed/);

    const activeMarker = join(userDataDir, 'catalog', 'old-framework', 'marker.txt');
    expect(await readFile(activeMarker, 'utf8')).toBe('old catalog');
    await expect(readFile(join(userDataDir, 'catalog-update.json'), 'utf8')).rejects.toThrow();
    await expect(readdir(join(userDataDir, 'catalog-backup'))).rejects.toThrow();
    expect(onCatalogChanged).not.toHaveBeenCalled();

    const entries = await readdir(userDataDir);
    expect(entries.some((entry) => entry.startsWith('catalog-staging-'))).toBe(false);
  });

  it('validates manifests before replacing the active catalog', async () => {
    const userDataDir = await createTemporaryDirectory('agentforge-remote-validation-');
    await writeExistingCatalog(userDataDir);
    const archive = createArchive({
      'catalog/broken-framework/manifest.yaml': 'id: broken-framework\nname: Broken\n',
    });
    const updater = createUpdater(userDataDir, createFetch(archive, sha256(archive)));

    await expect(updater.update()).rejects.toThrow(/failed validation/);

    const activeMarker = join(userDataDir, 'catalog', 'old-framework', 'marker.txt');
    expect(await readFile(activeMarker, 'utf8')).toBe('old catalog');
    await expect(readFile(join(userDataDir, 'catalog-update.json'), 'utf8')).rejects.toThrow();
  });

  it('restores the previous catalog when installation fails', async () => {
    const userDataDir = await createTemporaryDirectory('agentforge-remote-rollback-');
    await writeExistingCatalog(userDataDir);
    const archive = createArchive();
    const onCatalogChanged = vi.fn();
    const renameDirectory = vi.fn(async (from: string, to: string) => {
      if (from.includes('catalog-staging-') && to.endsWith(`${sep}catalog`)) {
        throw new Error('disk full');
      }

      await rename(from, to);
    });
    const updater = createUpdater(userDataDir, createFetch(archive, sha256(archive)), {
      renameDirectory,
      onCatalogChanged,
    });

    await expect(updater.update()).rejects.toThrow(/previous catalog was restored/);

    const activeMarker = join(userDataDir, 'catalog', 'old-framework', 'marker.txt');
    expect(await readFile(activeMarker, 'utf8')).toBe('old catalog');
    await expect(readdir(join(userDataDir, 'catalog-backup'))).rejects.toThrow();
    await expect(readFile(join(userDataDir, 'catalog-update.json'), 'utf8')).rejects.toThrow();
    expect(onCatalogChanged).not.toHaveBeenCalled();
    expect(renameDirectory).toHaveBeenCalledTimes(3);
  });

  it('falls back to branch assets when release assets are unavailable', async () => {
    const userDataDir = await createTemporaryDirectory('agentforge-remote-fallback-');
    await writeExistingCatalog(userDataDir);
    const archive = createArchive();
    const requests: string[] = [];
    const fetchImpl = vi.fn(async (input: string | URL) => {
      const url = String(input);
      requests.push(url);

      if (url.includes('/releases/latest/download/') || url.includes('/master/')) {
        return responseWithText('not found', 404);
      }

      if (url.endsWith('/main/catalog.zip')) {
        return responseWithArchive(archive);
      }

      if (url.endsWith('/main/catalog.sha256')) {
        return responseWithText(sha256(archive));
      }

      return responseWithText('not found', 404);
    }) as unknown as typeof fetch;
    const updater = createUpdater(userDataDir, fetchImpl);

    await updater.update();

    expect(requests).toContain(
      'https://github.com/agentforge-dev/catalog/releases/latest/download/catalog.zip',
    );
    expect(requests).toContain(
      'https://raw.githubusercontent.com/agentforge-dev/catalog/main/catalog.zip',
    );
    expect(
      await readFile(join(userDataDir, 'catalog', 'test-framework', 'manifest.yaml'), 'utf8'),
    ).toContain('id: test-framework');
  }, 20_000);

  it('reports a missing archive and checksum pair without touching the active catalog', async () => {
    const userDataDir = await createTemporaryDirectory('agentforge-remote-missing-');
    await writeExistingCatalog(userDataDir);
    const fetchImpl = vi.fn(async () =>
      responseWithText('not found', 404),
    ) as unknown as typeof fetch;
    const updater = createUpdater(userDataDir, fetchImpl);

    await expect(updater.update()).rejects.toThrow(/No catalog\.zip and catalog\.sha256 pair/);

    const activeMarker = join(userDataDir, 'catalog', 'old-framework', 'marker.txt');
    expect(await readFile(activeMarker, 'utf8')).toBe('old catalog');
  });

  it('installs a validated catalog, records metadata, and reports progress', async () => {
    const userDataDir = await createTemporaryDirectory('agentforge-remote-success-');
    await writeExistingCatalog(userDataDir);
    const archive = createArchive();
    const checksum = sha256(archive);
    const onCatalogChanged = vi.fn();
    const events: CatalogUpdateProgressEvent[] = [];
    const updater = createUpdater(userDataDir, createFetch(archive, `${checksum}  catalog.zip\n`), {
      onCatalogChanged,
    });

    const status = await updater.update((event) => events.push(event));

    expect(status).toEqual({
      source: 'remote',
      lastUpdatedAt: NOW.toISOString(),
      frameworkCount: 1,
      checksum,
      backupAvailable: true,
    });

    const installedManifest = await readFile(
      join(userDataDir, 'catalog', 'test-framework', 'manifest.yaml'),
      'utf8',
    );
    expect(installedManifest).toContain('id: test-framework');

    const backupMarker = join(userDataDir, 'catalog-backup', 'old-framework', 'marker.txt');
    expect(await readFile(backupMarker, 'utf8')).toBe('old catalog');

    const metadata = JSON.parse(
      await readFile(join(userDataDir, 'catalog-update.json'), 'utf8'),
    ) as Record<string, unknown>;
    expect(metadata).toMatchObject({
      version: 1,
      lastUpdatedAt: NOW.toISOString(),
      sourceUrl: REPOSITORY_URL,
      checksum,
      frameworkCount: 1,
    });

    expect(onCatalogChanged).toHaveBeenCalledTimes(1);
    expect(events.map((event) => event.stage)).toEqual([
      'downloading',
      'verifying',
      'validating',
      'installing',
      'completed',
    ]);
  }, 20_000);
});
