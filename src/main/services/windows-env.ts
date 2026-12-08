import { execFile } from 'node:child_process';

export const REG_TIMEOUT_MS = 3_000;

const MACHINE_ENVIRONMENT_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment';
const USER_ENVIRONMENT_KEY = 'HKCU\\Environment';
const REFRESH_INTERVAL_MS = 1_500;

type RegQueryRunner = (key: string) => Promise<string | null>;

export interface RefreshWindowsPathOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  runRegQuery?: RegQueryRunner;
  force?: boolean;
}

let lastRefreshAt = 0;

export function parseRegQueryValue(output: string): string | null {
  const match = /^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/im.exec(output);
  return match?.[1]?.trim() || null;
}

export function expandWindowsVariables(value: string, env: NodeJS.ProcessEnv): string {
  return value.replace(/%([^%]+)%/g, (match, name: string) => {
    const key = Object.keys(env).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
    const replacement = key ? env[key] : undefined;
    return replacement !== undefined ? replacement : match;
  });
}

export function mergePathValues(values: readonly (string | null | undefined)[]): string {
  const seen = new Set<string>();
  const entries: string[] = [];

  for (const value of values) {
    if (!value) {
      continue;
    }

    for (const rawEntry of value.split(';')) {
      const entry = rawEntry.trim().replace(/^"(.*)"$/, '$1');

      if (!entry) {
        continue;
      }

      const key = entry.toLowerCase();

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      entries.push(entry);
    }
  }

  return entries.join(';');
}

function queryRegistryPath(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    const finish = (value: string | null): void => resolve(value);

    try {
      execFile(
        'reg.exe',
        ['query', key, '/v', 'Path'],
        { windowsHide: true, timeout: REG_TIMEOUT_MS },
        (error, stdout) => {
          finish(error || typeof stdout !== 'string' ? null : parseRegQueryValue(stdout));
        },
      );
    } catch {
      finish(null);
    }
  });
}

/**
 * Rebuilds PATH from the registry so tools installed after the app started can
 * be found without a restart. Fixed arguments only; never accepts user input.
 */
export async function refreshWindowsPath(options: RefreshWindowsPathOptions = {}): Promise<void> {
  const platform = options.platform ?? process.platform;

  if (platform !== 'win32') {
    return;
  }

  const now = Date.now();

  if (!options.force && now - lastRefreshAt < REFRESH_INTERVAL_MS) {
    return;
  }

  lastRefreshAt = now;

  const env = options.env ?? process.env;
  const runRegQuery = options.runRegQuery ?? queryRegistryPath;
  const [machine, user] = await Promise.all([
    runRegQuery(MACHINE_ENVIRONMENT_KEY),
    runRegQuery(USER_ENVIRONMENT_KEY),
  ]);

  if (!machine && !user) {
    return;
  }

  const merged = mergePathValues([
    machine ? expandWindowsVariables(machine, env) : null,
    user ? expandWindowsVariables(user, env) : null,
    env.PATH ?? env.Path,
  ]);

  if (merged) {
    env.PATH = merged;
  }
}
