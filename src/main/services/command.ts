import { readdirSync, statSync } from 'node:fs';
import { win32 } from 'node:path';

export interface CommandTarget {
  executable: string;
  args: string[];
  windowsVerbatimArguments: boolean;
}

export interface ResolveCommandOptions {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  isFile?: (path: string) => boolean;
  listDir?: (path: string) => string[];
}

const WINDOWS_EXTENSIONS = new Set(['.com', '.exe', '.bat', '.cmd']);
const WINDOWS_BATCH_EXTENSIONS = new Set(['.bat', '.cmd']);
const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD';
const UNSAFE_BATCH_CHARACTERS = /["\0\r\n%]/;

function firstDefined(env: NodeJS.ProcessEnv, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = env[key];

    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
}

function defaultIsFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function defaultListDir(path: string): string[] {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
}

function environmentValue(env: NodeJS.ProcessEnv, keys: readonly string[]): string | null {
  const value = firstDefined(env, keys)?.trim();
  return value ? value : null;
}

function pythonVersionDirectories(
  parent: string,
  listDir: (path: string) => string[],
  includeRoot: boolean,
): string[] {
  return listDir(parent)
    .filter((name) => /^Python3\d+$/.test(name))
    .sort((left, right) => Number(right.slice(6)) - Number(left.slice(6)))
    .flatMap((name) => {
      const directory = win32.join(parent, name);
      return includeRoot ? [directory, win32.join(directory, 'Scripts')] : [win32.join(directory, 'Scripts')];
    });
}

/**
 * Directories that common Windows tool installers add to the user PATH but the
 * running process cannot see until it is restarted. Used only when resolving a
 * catalog-defined bare executable name that PATH did not locate.
 */
export function windowsFallbackDirectories(
  env: NodeJS.ProcessEnv,
  listDir: (path: string) => string[] = defaultListDir,
): string[] {
  const localAppData = environmentValue(env, ['LOCALAPPDATA', 'LocalAppData']);
  const appData = environmentValue(env, ['APPDATA', 'AppData']);
  const programFiles = environmentValue(env, ['ProgramFiles', 'PROGRAMFILES', 'ProgramW6432']);
  const candidates: string[] = [];

  if (localAppData) {
    candidates.push(win32.join(localAppData, 'Microsoft', 'WinGet', 'Links'));
    const pythonRoot = win32.join(localAppData, 'Programs', 'Python');
    candidates.push(win32.join(pythonRoot, 'Launcher'));
    candidates.push(...pythonVersionDirectories(pythonRoot, listDir, true));
  }

  if (appData) {
    candidates.push(win32.join(appData, 'npm'));
    candidates.push(win32.join(appData, 'Composer', 'vendor', 'bin'));
    candidates.push(...pythonVersionDirectories(win32.join(appData, 'Python'), listDir, false));
  }

  if (programFiles) {
    candidates.push(...pythonVersionDirectories(programFiles, listDir, true));
  }

  const seen = new Set<string>();
  return candidates.filter((directory) => {
    const key = directory.toLowerCase();

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function windowsExtensions(env: NodeJS.ProcessEnv): string[] {
  const raw = firstDefined(env, ['PATHEXT', 'Pathext', 'pathext']) ?? DEFAULT_PATHEXT;
  const extensions: string[] = [];

  for (const entry of raw.split(';')) {
    const extension = entry.trim().toLowerCase();

    if (WINDOWS_EXTENSIONS.has(extension) && !extensions.includes(extension)) {
      extensions.push(extension);
    }
  }

  return extensions.length > 0 ? extensions : ['.com', '.exe', '.bat', '.cmd'];
}

function resolveWindowsExecutable(
  executable: string,
  env: NodeJS.ProcessEnv,
  isFile: (path: string) => boolean,
  listDir: (path: string) => string[],
): string | null {
  const pathValue = firstDefined(env, ['PATH', 'Path', 'path']) ?? '';
  const pathDirectories = pathValue
    .split(';')
    .map((directory) => directory.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean);
  const directories = [...pathDirectories, ...windowsFallbackDirectories(env, listDir)];
  const extension = win32.extname(executable).toLowerCase();
  const candidates = WINDOWS_EXTENSIONS.has(extension)
    ? [executable]
    : windowsExtensions(env).map((candidateExtension) => `${executable}${candidateExtension}`);

  for (const directory of directories) {
    for (const candidate of candidates) {
      const path = win32.join(directory, candidate);

      if (isFile(path)) {
        return path;
      }
    }
  }

  return null;
}

function quoteBatchToken(value: string, label: string): string {
  if (UNSAFE_BATCH_CHARACTERS.test(value)) {
    throw new Error(
      `${label} contains characters that cannot be passed safely to a Windows batch command.`,
    );
  }

  return `"${value}"`;
}

function batchCommandTarget(
  resolvedExecutable: string,
  executable: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): CommandTarget {
  const comSpec = firstDefined(env, ['ComSpec', 'COMSPEC', 'comspec']) ?? 'cmd.exe';
  const tokens = [
    quoteBatchToken(resolvedExecutable, `The path for "${executable}"`),
    ...args.map((argument) => quoteBatchToken(argument, `An argument for "${executable}"`)),
  ];
  const commandLine = `"${tokens.join(' ')}"`;

  return {
    executable: comSpec,
    args: ['/d', '/v:off', '/s', '/c', commandLine],
    windowsVerbatimArguments: true,
  };
}

export function resolveCommandTarget(
  executable: string,
  args: readonly string[],
  options: ResolveCommandOptions = {},
): CommandTarget {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;

  if (platform !== 'win32') {
    return { executable, args: [...args], windowsVerbatimArguments: false };
  }

  const resolved = resolveWindowsExecutable(
    executable,
    env,
    options.isFile ?? defaultIsFile,
    options.listDir ?? defaultListDir,
  );

  if (!resolved) {
    return { executable, args: [...args], windowsVerbatimArguments: false };
  }

  const extension = win32.extname(resolved).toLowerCase();

  if (WINDOWS_BATCH_EXTENSIONS.has(extension)) {
    return batchCommandTarget(resolved, executable, args, env);
  }

  return { executable: resolved, args: [...args], windowsVerbatimArguments: false };
}
