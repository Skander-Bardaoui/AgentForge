import { createHash, timingSafeEqual } from 'node:crypto';
import {
  access,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { app } from 'electron';
import { unzipSync } from 'fflate';
import { z } from 'zod';
import type { CatalogUpdateProgressEvent, CatalogUpdateStatus } from '@shared/types';
import { CatalogLoader, getBundledCatalogDir, refreshCatalogLoader } from './catalog';
import { getAppSettings } from './settings';

export const CATALOG_ARCHIVE_FILE = 'catalog.zip';
export const CATALOG_CHECKSUM_FILE = 'catalog.sha256';

const ACTIVE_CATALOG_DIRECTORY = 'catalog';
const BACKUP_CATALOG_DIRECTORY = 'catalog-backup';
const UPDATE_METADATA_FILE = 'catalog-update.json';
const STAGING_PREFIX = 'catalog-staging-';
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_CHECKSUM_BYTES = 4096;
const MAX_ARCHIVE_ENTRIES = 20_000;
const MAX_CATALOG_DEPTH = 4;
const ARCHIVE_ENTRY = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[^\\\0]+$/;
const GITHUB_REPOSITORY = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;
const SHA256_DIGEST = /\b([a-fA-F0-9]{64})\b/;

const updateMetadataSchema = z
  .strictObject({
    version: z.literal(1),
    lastUpdatedAt: z.iso.datetime(),
    sourceUrl: z.string().min(1),
    checksum: z.string().regex(/^[a-f0-9]{64}$/),
    frameworkCount: z.number().int().nonnegative(),
  })
  .strict();

type UpdateMetadata = z.infer<typeof updateMetadataSchema>;

interface GitHubSource {
  archiveUrl: string;
  checksumUrl: string;
}

export interface RemoteCatalogUpdaterOptions {
  userDataDir: string;
  bundledCatalogDir: string;
  getRemoteCatalogUrl: () => Promise<string>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  renameDirectory?: (from: string, to: string) => Promise<void>;
  onCatalogChanged?: () => void;
  timeoutMs?: number;
  maxArchiveBytes?: number;
}

export type CatalogUpdateProgressListener = (event: CatalogUpdateProgressEvent) => void;

export class CatalogUpdateError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CatalogUpdateError';
  }
}

function githubSources(repositoryUrl: string): GitHubSource[] {
  const match = GITHUB_REPOSITORY.exec(repositoryUrl);

  if (!match) {
    throw new CatalogUpdateError('The remote catalog URL must be an HTTPS GitHub repository URL.');
  }

  const owner = match[1] ?? '';
  const repository = match[2] ?? '';
  const branches = ['main', 'master'];
  const base = `https://github.com/${owner}/${repository}`;
  const raw = `https://raw.githubusercontent.com/${owner}/${repository}`;

  return [
    {
      archiveUrl: `${base}/releases/latest/download/${CATALOG_ARCHIVE_FILE}`,
      checksumUrl: `${base}/releases/latest/download/${CATALOG_CHECKSUM_FILE}`,
    },
    ...branches.map((branch) => ({
      archiveUrl: `${raw}/${branch}/${CATALOG_ARCHIVE_FILE}`,
      checksumUrl: `${raw}/${branch}/${CATALOG_CHECKSUM_FILE}`,
    })),
  ];
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function writeJsonAtomically(path: string, value: unknown): Promise<void> {
  const temporaryPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporaryPath, path);
}

async function readLimitedText(response: Response, limit: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();

    if (Buffer.byteLength(text) > limit) {
      throw new CatalogUpdateError('The remote checksum file is unexpectedly large.');
    }

    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    received += value.byteLength;

    if (received > limit) {
      await reader.cancel();
      throw new CatalogUpdateError('The remote checksum file is unexpectedly large.');
    }

    chunks.push(value);
  }

  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString('utf8');
}

function verifyChecksum(archive: Buffer, checksumFile: string): string {
  const match = SHA256_DIGEST.exec(checksumFile);

  if (!match?.[1]) {
    throw new CatalogUpdateError('The remote checksum file does not publish a SHA-256 digest.');
  }

  const expected = Buffer.from(match[1], 'hex');
  const actual = createHash('sha256').update(archive).digest();

  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new CatalogUpdateError(
      'Checksum verification failed. The downloaded catalog was not installed.',
    );
  }

  return actual.toString('hex');
}

async function extractArchive(archive: Buffer, destination: string): Promise<void> {
  let files: Record<string, Uint8Array>;

  try {
    files = unzipSync(new Uint8Array(archive));
  } catch (error) {
    throw new CatalogUpdateError('The downloaded catalog archive is not a valid ZIP file.', {
      cause: error,
    });
  }

  const entries = Object.entries(files);

  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new CatalogUpdateError('The downloaded catalog archive contains too many files.');
  }

  for (const [entryPath, data] of entries) {
    if (entryPath.endsWith('/')) {
      continue;
    }

    if (!ARCHIVE_ENTRY.test(entryPath)) {
      throw new CatalogUpdateError(`The catalog archive contains an unsafe path: "${entryPath}".`);
    }

    const target = resolve(destination, entryPath);

    if (target !== destination && !target.startsWith(`${destination}${sep}`)) {
      throw new CatalogUpdateError(`The catalog archive escapes its destination: "${entryPath}".`);
    }

    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }
}

async function directoryHasFrameworks(directory: string): Promise<boolean> {
  let entries;

  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return false;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    if (await pathExists(join(directory, entry.name, 'manifest.yaml'))) {
      return true;
    }
  }

  return false;
}

async function findCatalogDirectory(directory: string, depth = 0): Promise<string | null> {
  if (await directoryHasFrameworks(directory)) {
    return directory;
  }

  if (depth >= MAX_CATALOG_DEPTH) {
    return null;
  }

  let entries;

  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return null;
  }

  const childDirectories = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .sort((left, right) => left.name.localeCompare(right.name));

  for (const entry of childDirectories) {
    const found = await findCatalogDirectory(join(directory, entry.name), depth + 1);

    if (found) {
      return found;
    }
  }

  return null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class RemoteCatalogUpdater {
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;
  private readonly renameDirectory: (from: string, to: string) => Promise<void>;
  private readonly onCatalogChanged: () => void;
  private readonly timeoutMs: number;
  private readonly maxArchiveBytes: number;
  private inFlight: Promise<CatalogUpdateStatus> | null = null;

  constructor(private readonly options: RemoteCatalogUpdaterOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.renameDirectory = options.renameDirectory ?? rename;
    this.onCatalogChanged = options.onCatalogChanged ?? (() => undefined);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxArchiveBytes = options.maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES;
  }

  update(listener?: CatalogUpdateProgressListener): Promise<CatalogUpdateStatus> {
    if (this.inFlight) {
      return this.inFlight;
    }

    const operation = this.runUpdate(listener);
    this.inFlight = operation;

    return operation.finally(() => {
      this.inFlight = null;
    });
  }

  async getStatus(): Promise<CatalogUpdateStatus> {
    const activeDir = this.activeCatalogDir();
    const backupAvailable = await pathExists(this.backupCatalogDir());

    if (!(await pathExists(activeDir))) {
      return {
        source: 'bundled',
        lastUpdatedAt: null,
        frameworkCount: null,
        checksum: null,
        backupAvailable,
      };
    }

    const metadata = await this.readMetadata();

    return {
      source: 'remote',
      lastUpdatedAt: metadata?.lastUpdatedAt ?? null,
      frameworkCount: metadata?.frameworkCount ?? null,
      checksum: metadata?.checksum ?? null,
      backupAvailable,
    };
  }

  private async runUpdate(listener?: CatalogUpdateProgressListener): Promise<CatalogUpdateStatus> {
    const emit = (
      stage: CatalogUpdateProgressEvent['stage'],
      message: string,
      percent: number | null = null,
    ): void => {
      listener?.({ stage, message, percent, timestamp: this.now().toISOString() });
    };

    let stagingRoot: string | null = null;

    try {
      const repositoryUrl = await this.options.getRemoteCatalogUrl();
      const sources = githubSources(repositoryUrl);

      emit('downloading', 'Downloading the remote catalog archive.', 0);
      const downloaded = await this.downloadArchive(sources, emit);

      emit('verifying', 'Verifying the archive SHA-256 checksum.');
      const checksum = verifyChecksum(downloaded.archive, downloaded.checksumFile);

      await mkdir(this.options.userDataDir, { recursive: true });
      stagingRoot = await mkdtemp(join(this.options.userDataDir, STAGING_PREFIX));

      emit('validating', 'Validating catalog manifests and skills.', null);
      await extractArchive(downloaded.archive, stagingRoot);
      const stagedCatalog = await findCatalogDirectory(stagingRoot);

      if (!stagedCatalog) {
        throw new CatalogUpdateError(
          'The downloaded archive does not contain a recognizable catalog directory.',
        );
      }

      const frameworkCount = await this.validateCatalog(stagedCatalog);

      emit('installing', 'Installing the validated catalog.', null);
      const metadata: UpdateMetadata = {
        version: 1,
        lastUpdatedAt: this.now().toISOString(),
        sourceUrl: repositoryUrl,
        checksum,
        frameworkCount,
      };
      await this.installCatalog(stagedCatalog, metadata);

      this.onCatalogChanged();
      emit('completed', `Catalog updated with ${frameworkCount} frameworks.`, 100);

      return this.getStatus();
    } catch (error) {
      emit('failed', errorMessage(error), null);
      throw error;
    } finally {
      if (stagingRoot) {
        await rm(stagingRoot, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  }

  private async downloadArchive(
    sources: readonly GitHubSource[],
    emit: (
      stage: CatalogUpdateProgressEvent['stage'],
      message: string,
      percent?: number | null,
    ) => void,
  ): Promise<{ archive: Buffer; checksumFile: string }> {
    for (const source of sources) {
      const response = await this.fetchImpl(source.archiveUrl, {
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: 'follow',
      });

      if (response.status === 404) {
        continue;
      }

      if (!response.ok) {
        throw new CatalogUpdateError(
          `Unable to download the remote catalog (HTTP ${response.status}).`,
        );
      }

      const archive = await this.readArchive(response, emit);
      const checksumResponse = await this.fetchImpl(source.checksumUrl, {
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: 'follow',
      });

      if (checksumResponse.status === 404) {
        continue;
      }

      if (!checksumResponse.ok) {
        throw new CatalogUpdateError(
          `Unable to download ${CATALOG_CHECKSUM_FILE} (HTTP ${checksumResponse.status}).`,
        );
      }

      const checksumFile = await readLimitedText(checksumResponse, MAX_CHECKSUM_BYTES);

      return { archive, checksumFile };
    }

    throw new CatalogUpdateError(
      `No ${CATALOG_ARCHIVE_FILE} and ${CATALOG_CHECKSUM_FILE} pair was found in the latest release or on the main and master branches.`,
    );
  }

  private async readArchive(
    response: Response,
    emit: (
      stage: CatalogUpdateProgressEvent['stage'],
      message: string,
      percent?: number | null,
    ) => void,
  ): Promise<Buffer> {
    const declaredLength = Number(response.headers.get('content-length') ?? '');

    if (!response.body) {
      const archive = Buffer.from(await response.arrayBuffer());

      if (archive.byteLength > this.maxArchiveBytes) {
        throw new CatalogUpdateError('The remote catalog archive is too large.');
      }

      return archive;
    }

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      received += value.byteLength;

      if (received > this.maxArchiveBytes) {
        await reader.cancel();
        throw new CatalogUpdateError('The remote catalog archive is too large.');
      }

      chunks.push(Buffer.from(value));

      if (Number.isFinite(declaredLength) && declaredLength > 0) {
        emit(
          'downloading',
          'Downloading the remote catalog archive.',
          Math.min(99, Math.round((received / declaredLength) * 100)),
        );
      }
    }

    return Buffer.concat(chunks);
  }

  private async validateCatalog(catalogDir: string): Promise<number> {
    try {
      const loader = new CatalogLoader(catalogDir);
      const frameworks = await loader.listFrameworks();

      if (frameworks.length === 0) {
        throw new CatalogUpdateError('The downloaded catalog does not contain any frameworks.');
      }

      for (const framework of frameworks) {
        await loader.getAgentContext(framework.id);
      }

      return frameworks.length;
    } catch (error) {
      if (error instanceof CatalogUpdateError) {
        throw error;
      }

      throw new CatalogUpdateError(
        `The downloaded catalog failed validation: ${errorMessage(error)}`,
        { cause: error },
      );
    }
  }

  private async installCatalog(stagedCatalog: string, metadata: UpdateMetadata): Promise<void> {
    const activeDir = this.activeCatalogDir();
    const backupDir = this.backupCatalogDir();

    await rm(backupDir, { recursive: true, force: true });

    if (await pathExists(activeDir)) {
      await this.renameDirectory(activeDir, backupDir);
    } else {
      await cp(this.options.bundledCatalogDir, backupDir, { recursive: true });
    }

    try {
      await this.renameDirectory(stagedCatalog, activeDir);
      await writeJsonAtomically(this.metadataPath(), metadata);
    } catch (error) {
      await rm(activeDir, { recursive: true, force: true }).catch(() => undefined);

      try {
        await this.renameDirectory(backupDir, activeDir);
      } catch (rollbackError) {
        throw new CatalogUpdateError(
          `Catalog installation failed and the backup could not be restored: ${errorMessage(rollbackError)}`,
          { cause: error },
        );
      }

      throw new CatalogUpdateError(
        `Catalog installation failed. The previous catalog was restored: ${errorMessage(error)}`,
        { cause: error },
      );
    }
  }

  private async readMetadata(): Promise<UpdateMetadata | null> {
    let source: string;

    try {
      source = await readFile(this.metadataPath(), 'utf8');
    } catch {
      return null;
    }

    try {
      const result = updateMetadataSchema.safeParse(JSON.parse(source));
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  }

  private activeCatalogDir(): string {
    return join(this.options.userDataDir, ACTIVE_CATALOG_DIRECTORY);
  }

  private backupCatalogDir(): string {
    return join(this.options.userDataDir, BACKUP_CATALOG_DIRECTORY);
  }

  private metadataPath(): string {
    return join(this.options.userDataDir, UPDATE_METADATA_FILE);
  }
}

let defaultUpdater: RemoteCatalogUpdater | null = null;

export function getRemoteCatalogUpdater(): RemoteCatalogUpdater {
  if (!defaultUpdater) {
    defaultUpdater = new RemoteCatalogUpdater({
      userDataDir: app.getPath('userData'),
      bundledCatalogDir: getBundledCatalogDir(),
      getRemoteCatalogUrl: async () => (await getAppSettings()).remoteCatalogUrl,
      onCatalogChanged: refreshCatalogLoader,
    });
  }

  return defaultUpdater;
}

export function updateRemoteCatalog(
  listener?: CatalogUpdateProgressListener,
): Promise<CatalogUpdateStatus> {
  return getRemoteCatalogUpdater().update(listener);
}

export function getCatalogUpdateStatus(): Promise<CatalogUpdateStatus> {
  return getRemoteCatalogUpdater().getStatus();
}
