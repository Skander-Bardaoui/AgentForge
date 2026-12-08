import { spawn, type ChildProcess } from 'node:child_process';
import semver from 'semver';
import type {
  CheckResult,
  FrameworkCheckResult,
  FrameworkRequirement,
  SupportedPlatform,
} from '@shared/types';
import { getFramework } from './catalog';
import { resolveCommandTarget } from './command';
import { refreshWindowsPath } from './windows-env';

export const CHECK_TIMEOUT_MS = 10_000;

const MAX_OUTPUT_CHARS = 64 * 1024;
const EXECUTABLE_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const SHELL_SYNTAX = /[;&|<>`$\r\n]/;
const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-?]*[ -/]*[@-~]`, 'g');

interface ParsedCommand {
  executable: string;
  args: string[];
}

interface CommandExecution {
  executable: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  spawnError: NodeJS.ErrnoException | null;
}

export function detectPlatform(platform: NodeJS.Platform): SupportedPlatform {
  switch (platform) {
    case 'win32':
      return 'windows';
    case 'darwin':
      return 'macos';
    case 'linux':
      return 'linux';
    default:
      throw new Error(`Unsupported platform: ${platform}.`);
  }
}

export function getPlatform(): SupportedPlatform {
  return detectPlatform(process.platform);
}

function parseCheckCommand(command: string): ParsedCommand {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (const character of command) {
    if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        current += character;
      }

      continue;
    }

    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }

    if (/\s/.test(character)) {
      if (current) {
        tokens.push(current);
        current = '';
      }

      continue;
    }

    if (SHELL_SYNTAX.test(character)) {
      throw new Error('Catalog check commands must not contain shell syntax.');
    }

    current += character;
  }

  if (quote) {
    throw new Error('Catalog check command contains an unterminated quote.');
  }

  if (current) {
    tokens.push(current);
  }

  const [executable, ...args] = tokens;

  if (!executable || !EXECUTABLE_PATTERN.test(executable)) {
    throw new Error('Catalog check command must start with a bare executable name.');
  }

  return { executable, args };
}

function appendOutput(current: string, chunk: Buffer | string): string {
  if (current.length >= MAX_OUTPUT_CHARS) {
    return current;
  }

  return (current + chunk.toString()).slice(0, MAX_OUTPUT_CHARS);
}

function executeCheckCommand(command: string): Promise<CommandExecution> {
  const { executable, args } = parseCheckCommand(command);

  return new Promise((resolve) => {
    let child: ChildProcess;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (execution: CommandExecution): void => {
      if (settled) {
        return;
      }

      settled = true;

      if (timer) {
        clearTimeout(timer);
      }

      resolve(execution);
    };

    try {
      const target = resolveCommandTarget(executable, args);

      child = spawn(target.executable, target.args, {
        shell: false,
        windowsHide: true,
        windowsVerbatimArguments: target.windowsVerbatimArguments,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      finish({
        executable,
        stdout,
        stderr,
        exitCode: null,
        signal: null,
        timedOut: false,
        spawnError: error as NodeJS.ErrnoException,
      });
      return;
    }

    child.stdout?.on('data', (chunk: Buffer | string) => {
      stdout = appendOutput(stdout, chunk);
    });

    child.stderr?.on('data', (chunk: Buffer | string) => {
      stderr = appendOutput(stderr, chunk);
    });

    timer = setTimeout(() => {
      if (settled) {
        return;
      }

      finish({
        executable,
        stdout,
        stderr,
        exitCode: null,
        signal: null,
        timedOut: true,
        spawnError: null,
      });

      try {
        child.kill();
      } catch {
        // The timeout result stands even if termination fails.
      }
    }, CHECK_TIMEOUT_MS);

    child.on('error', (error: NodeJS.ErrnoException) => {
      finish({
        executable,
        stdout,
        stderr,
        exitCode: null,
        signal: null,
        timedOut: false,
        spawnError: error,
      });
    });

    child.on('close', (code, signal) => {
      finish({
        executable,
        stdout,
        stderr,
        exitCode: code,
        signal,
        timedOut: false,
        spawnError: null,
      });
    });
  });
}

function extractVersion(output: string, versionRegex: string): string | null {
  let expression: RegExp;

  try {
    expression = new RegExp(versionRegex);
  } catch (error) {
    throw new Error(`Invalid versionRegex "${versionRegex}".`, { cause: error });
  }

  const match = expression.exec(output.replace(ANSI_ESCAPE, ''));
  const version = match?.[1] ?? match?.[0];

  return version?.trim() || null;
}

function missingResult(requirement: FrameworkRequirement, error: string): CheckResult {
  return {
    requirementId: requirement.id,
    name: requirement.name,
    status: 'missing',
    detectedVersion: null,
    error,
  };
}

async function checkRequirement(
  requirement: FrameworkRequirement,
  platform: SupportedPlatform,
): Promise<CheckResult> {
  const execution = await executeCheckCommand(selectCheckCommand(requirement, platform));

  if (execution.spawnError) {
    const error =
      execution.spawnError.code === 'ENOENT'
        ? `Command not found: ${execution.executable}.`
        : `Unable to start ${execution.executable}: ${execution.spawnError.message}`;

    return missingResult(requirement, error);
  }

  if (execution.timedOut) {
    return missingResult(requirement, `Command timed out after ${CHECK_TIMEOUT_MS} ms.`);
  }

  if (execution.exitCode !== 0) {
    const error =
      execution.exitCode === null
        ? `Command terminated by signal ${execution.signal ?? 'unknown'}.`
        : `Command exited with code ${execution.exitCode}.`;

    return missingResult(requirement, error);
  }

  const detectedVersion = extractVersion(
    `${execution.stdout}\n${execution.stderr}`,
    requirement.versionRegex,
  );

  if (!detectedVersion) {
    return missingResult(requirement, `Command did not report a version for ${requirement.name}.`);
  }

  const detected = semver.coerce(detectedVersion);
  const minimum = semver.coerce(requirement.minVersion);

  if (!detected) {
    return missingResult(
      requirement,
      `Detected version "${detectedVersion}" is not semver-compatible.`,
    );
  }

  if (!minimum) {
    throw new Error(
      `Invalid minVersion "${requirement.minVersion}" for requirement "${requirement.id}".`,
    );
  }

  return {
    requirementId: requirement.id,
    name: requirement.name,
    status: semver.gte(detected, minimum) ? 'installed' : 'outdated',
    detectedVersion,
    error: null,
  };
}

export function selectCheckCommand(
  requirement: FrameworkRequirement,
  platform: SupportedPlatform,
): string {
  return requirement.checkCommands?.[platform] ?? requirement.checkCommand;
}

// Only checkCommand values loaded from a catalog manifest reach spawn.
export async function checkFramework(frameworkId: string): Promise<FrameworkCheckResult> {
  const framework = await getFramework(frameworkId);

  if (!framework) {
    throw new Error(`Unknown framework "${frameworkId}".`);
  }

  const platform = getPlatform();
  await refreshWindowsPath();
  const results = await Promise.all(
    framework.requirements.map((requirement) => checkRequirement(requirement, platform)),
  );

  return {
    frameworkId: framework.id,
    platform,
    results,
  };
}

export async function checkFrameworkRequirement(
  frameworkId: string,
  requirementId: string,
): Promise<CheckResult> {
  const framework = await getFramework(frameworkId);

  if (!framework) {
    throw new Error(`Unknown framework "${frameworkId}".`);
  }

  const requirement = framework.requirements.find((entry) => entry.id === requirementId);

  if (!requirement) {
    throw new Error(`Unknown requirement "${requirementId}" for framework "${frameworkId}".`);
  }

  await refreshWindowsPath();
  return checkRequirement(requirement, getPlatform());
}
