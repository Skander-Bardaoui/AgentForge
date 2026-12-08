import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, rmdir, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { app, BrowserWindow, shell } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import type {
  FrameworkManifest,
  ScaffoldOptions,
  ScaffoldOutputEvent,
  ScaffoldPreview,
  ScaffoldSessionResult,
  ScaffoldSessionStatus,
  ScaffoldStatusEvent,
} from '@shared/types';
import { getFramework } from './catalog';
import { resolveCommandTarget } from './command';

export const SCAFFOLD_TIMEOUT_MS = 10 * 60_000;

const MAX_LINE_LENGTH = 8192;
const MAX_OPTION_COUNT = 16;
const MAX_OPTION_VALUE_LENGTH = 256;
const EXECUTABLE_PATTERN = /^[A-Za-z0-9._-]+$/;
const SHELL_METACHARACTERS = /[;&|<>`$\r\n]/;
const PLACEHOLDER = /\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/g;
const PROJECT_NAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9_-])?$/;
const GROUP_ID_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/;
const PACKAGE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/;
const OPTION_VALUE_PATTERN = /^[A-Za-z0-9._@+/:][A-Za-z0-9._@+,/:=~ -]{0,255}$/;
const DISPLAY_SAFE_ARGUMENT = /^[A-Za-z0-9._@+/:=,-]+$/;

export type ScaffoldEventChannel =
  typeof IPC_CHANNELS.scaffoldOutput | typeof IPC_CHANNELS.scaffoldStatus;

export interface ScaffoldEventSink {
  send(channel: ScaffoldEventChannel, payload: unknown): void;
}

export interface ScaffoldRunOptions {
  eventSink?: ScaffoldEventSink;
  logDirectory?: string;
  timeoutMs?: number;
}

export interface BuiltScaffoldCommand {
  executable: string;
  args: string[];
  display: string;
}

export interface ScaffoldTarget {
  folder: string;
  projectPath: string;
}

interface ScaffoldExecution {
  spawnError: NodeJS.ErrnoException | null;
  timedOut: boolean;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
}

interface ScaffoldSessionInput {
  id: string;
  frameworkId: string;
  name: string;
  folder: string;
  projectPath: string;
  command: BuiltScaffoldCommand;
  eventSink: ScaffoldEventSink;
  logger: SessionLogger;
  timeoutMs: number;
}

const sessions = new Map<string, ScaffoldSessionController>();

function createDefaultEventSink(): ScaffoldEventSink {
  return {
    send: (channel, payload) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) {
          window.webContents.send(channel, payload);
        }
      }
    },
  };
}

function defaultLogDirectory(): string {
  return join(app.getPath('userData'), 'scaffold-logs');
}

function redactSecrets(value: string): string {
  return value
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]')
    .replace(
      /((?:--?)?(?:password|passwd|token|secret|api[-_]?key)\s*[=:]\s*)(\S+)/gi,
      '$1[redacted]',
    )
    .replace(/(authorization\s*[=:]\s*)(.+)$/gim, '$1[redacted]');
}

class SessionLogger {
  private chain: Promise<void> = Promise.resolve();

  constructor(readonly path: string) {}

  write(message: string): void {
    const line = `${new Date().toISOString()} ${redactSecrets(message)}\n`;
    this.chain = this.chain.then(() => appendFile(this.path, line, 'utf8')).catch(() => undefined);
  }

  async flush(): Promise<void> {
    await this.chain;
  }
}

class LineBuffer {
  private buffer = '';

  push(chunk: Buffer | string, onLine: (line: string) => void): void {
    this.buffer += chunk.toString();
    const parts = this.buffer.split(/\r?\n/);
    this.buffer = parts.pop() ?? '';

    for (const line of parts) {
      onLine(line);
    }

    if (this.buffer.length > MAX_LINE_LENGTH) {
      onLine(`${this.buffer.slice(0, MAX_LINE_LENGTH)} [truncated]`);
      this.buffer = '';
    }
  }

  flush(onLine: (line: string) => void): void {
    if (this.buffer.length > 0) {
      onLine(this.buffer);
      this.buffer = '';
    }
  }
}

function tokenizeScaffoldTemplate(template: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let started = false;

  for (const character of template) {
    if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        current += character;
      }

      started = true;
      continue;
    }

    if (character === '"' || character === "'") {
      quote = character;
      started = true;
      continue;
    }

    if (/\s/.test(character)) {
      if (started) {
        tokens.push(current);
        current = '';
        started = false;
      }

      continue;
    }

    if (SHELL_METACHARACTERS.test(character)) {
      throw new Error('Unsupported shell syntax in scaffold command.');
    }

    current += character;
    started = true;
  }

  if (quote) {
    throw new Error('Scaffold command contains an unterminated quote.');
  }

  if (started) {
    tokens.push(current);
  }

  return tokens;
}

function quoteDisplayArgument(argument: string): string {
  if (argument.length > 0 && DISPLAY_SAFE_ARGUMENT.test(argument)) {
    return argument;
  }

  return `"${argument.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function formatScaffoldCommand(executable: string, args: readonly string[]): string {
  return [executable, ...args].map(quoteDisplayArgument).join(' ');
}

export function validateScaffoldName(value: string): string {
  const name = value.trim();

  if (!name) {
    throw new Error('Enter a project name.');
  }

  if (!PROJECT_NAME_PATTERN.test(name)) {
    throw new Error(
      'Project names must start with a letter or number and use only letters, numbers, dots, dashes, or underscores.',
    );
  }

  return name;
}

export function validateScaffoldGroupId(value: string): string {
  const groupId = value.trim();

  if (!groupId) {
    return '';
  }

  if (groupId.length > 128 || !GROUP_ID_PATTERN.test(groupId)) {
    throw new Error('Group IDs must use dot-separated identifiers such as com.example.');
  }

  return groupId;
}

function validateOptionValue(variableName: string, value: string): string {
  if (value.length > MAX_OPTION_VALUE_LENGTH || !OPTION_VALUE_PATTERN.test(value)) {
    throw new Error(
      `The value for "${variableName}" contains unsupported characters or starts with an option flag.`,
    );
  }

  if (variableName === 'packageName' && !PACKAGE_NAME_PATTERN.test(value)) {
    throw new Error('Package names must use dot-separated Java identifiers.');
  }

  return value;
}

function collectScaffoldValues(
  manifest: FrameworkManifest,
  input: Pick<ScaffoldOptions, 'name' | 'groupId' | 'options'>,
): Map<string, string> {
  const scaffold = manifest.scaffold;

  if (!scaffold || typeof scaffold.command !== 'string' || scaffold.command.trim() === '') {
    throw new Error(`The ${manifest.name} catalog entry does not define a scaffold command.`);
  }

  const declared = new Map(scaffold.variables.map((variable) => [variable.name, variable]));
  const values = new Map<string, string>();

  for (const variable of scaffold.variables) {
    if (variable.default === undefined || variable.default.trim() === '') {
      continue;
    }

    if (variable.name === 'groupId') {
      const groupId = validateScaffoldGroupId(variable.default);

      if (groupId) {
        values.set(variable.name, groupId);
      }

      continue;
    }

    values.set(variable.name, validateOptionValue(variable.name, variable.default.trim()));
  }

  const options = input.options ?? {};
  const optionEntries = Object.entries(options);

  if (optionEntries.length > MAX_OPTION_COUNT) {
    throw new Error('Too many scaffold options were supplied.');
  }

  for (const [key, rawValue] of optionEntries) {
    if (key === 'projectName' || key === 'groupId') {
      throw new Error(`"${key}" is supplied through its dedicated field.`);
    }

    if (!declared.has(key)) {
      throw new Error(`Unknown scaffold option "${key}".`);
    }

    if (typeof rawValue !== 'string') {
      throw new Error(`The value for "${key}" must be a string.`);
    }

    const value = rawValue.trim();

    if (value) {
      values.set(key, validateOptionValue(key, value));
    }
  }

  const name = validateScaffoldName(input.name);
  const groupId = validateScaffoldGroupId(input.groupId);

  values.set('projectName', name);

  if (groupId) {
    values.set('groupId', groupId);
  } else {
    values.delete('groupId');
  }

  if (declared.has('packageName') && !values.get('packageName')) {
    const namespace = groupId || values.get('groupId') || 'com.example';
    const leaf = name.replace(/[^A-Za-z0-9]/g, '').toLowerCase() || 'app';
    values.set('packageName', validateOptionValue('packageName', `${namespace}.${leaf}`));
  }

  for (const match of scaffold.command.matchAll(PLACEHOLDER)) {
    const placeholder = match[1];

    if (!placeholder) {
      continue;
    }

    if (!declared.has(placeholder)) {
      throw new Error(`The scaffold command references undefined variable "${placeholder}".`);
    }

    if (!values.get(placeholder)) {
      throw new Error(`Provide a value for "${placeholder}" before scaffolding.`);
    }
  }

  return values;
}

export function buildScaffoldCommand(
  manifest: FrameworkManifest,
  input: Pick<ScaffoldOptions, 'name' | 'groupId' | 'options'>,
): BuiltScaffoldCommand {
  const values = collectScaffoldValues(manifest, input);
  const tokens = tokenizeScaffoldTemplate(manifest.scaffold.command).map((token) => {
    const substituted = token.replace(PLACEHOLDER, (_match, placeholder: string) => {
      return values.get(placeholder) ?? '';
    });

    if (substituted.includes('{{')) {
      throw new Error('The scaffold command contains an unresolved variable.');
    }

    return substituted;
  });
  const executable = tokens[0];

  if (!executable) {
    throw new Error('The scaffold command is empty.');
  }

  if (!EXECUTABLE_PATTERN.test(executable)) {
    throw new Error(`Unsupported scaffold executable "${executable}".`);
  }

  const args = tokens.slice(1);

  return {
    executable,
    args,
    display: formatScaffoldCommand(executable, args),
  };
}

export async function validateScaffoldTarget(
  folderInput: string,
  nameInput: string,
): Promise<ScaffoldTarget> {
  const name = validateScaffoldName(nameInput);
  const folder = typeof folderInput === 'string' ? folderInput.trim() : '';

  if (!folder || !isAbsolute(folder)) {
    throw new Error('Choose an absolute target folder.');
  }

  const folderInfo = await stat(folder).catch(() => null);

  if (!folderInfo) {
    throw new Error('The target folder does not exist.');
  }

  if (!folderInfo.isDirectory()) {
    throw new Error('The target path is not a folder.');
  }

  const projectPath = join(folder, name);
  const projectInfo = await stat(projectPath).catch(() => null);

  if (projectInfo) {
    throw new Error(`The project folder already exists: ${projectPath}`);
  }

  return { folder, projectPath };
}

async function requireFramework(frameworkId: string): Promise<FrameworkManifest> {
  const framework = await getFramework(frameworkId);

  if (!framework) {
    throw new Error(`Unknown framework "${frameworkId}".`);
  }

  return framework;
}

export async function previewScaffold(input: ScaffoldOptions): Promise<ScaffoldPreview> {
  const manifest = await requireFramework(input.frameworkId);
  const command = buildScaffoldCommand(manifest, input);
  const name = validateScaffoldName(input.name);
  const folder = typeof input.folder === 'string' ? input.folder.trim() : '';

  return {
    command: command.display,
    projectPath: folder && isAbsolute(folder) ? join(folder, name) : null,
  };
}

function terminateProcessTree(child: ChildProcess): void {
  const pid = child.pid;

  if (!pid) {
    child.kill();
    return;
  }

  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], {
      shell: false,
      windowsHide: true,
      stdio: 'ignore',
    });

    killer.on('error', () => {
      child.kill();
    });
    killer.on('exit', (code) => {
      if (code !== 0) {
        child.kill();
      }
    });

    return;
  }

  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    child.kill();
  }
}

class ScaffoldSessionController {
  readonly id: string;
  readonly startedAt = new Date().toISOString();

  private status: ScaffoldSessionStatus = 'running';
  private finishedAt: string | null = null;
  private exitCode: number | null = null;
  private error: string | null = null;
  private cancelled = false;
  private running = true;
  private outputPath: string;
  private activeChild: ChildProcess | null = null;

  constructor(private readonly input: ScaffoldSessionInput) {
    this.id = input.id;
    this.outputPath = input.folder;
  }

  async run(): Promise<ScaffoldSessionResult> {
    this.input.logger.write(
      `Session ${this.id} started for ${this.input.frameworkId} in ${this.input.folder}.`,
    );
    this.input.logger.write(`Command: ${this.input.command.display}`);
    this.emitStatus();

    const execution = await this.executeCommand();

    this.exitCode = execution.exitCode;
    this.finishedAt = new Date().toISOString();
    this.outputPath = await this.resolveOutputPath();
    this.running = false;

    if (this.cancelled) {
      this.status = 'cancelled';
      this.error = 'Scaffold cancelled.';
    } else if (execution.timedOut) {
      this.status = 'failed';
      this.error = `Command timed out after ${this.input.timeoutMs} ms.`;
    } else if (execution.spawnError) {
      this.status = 'failed';
      this.error =
        execution.spawnError.code === 'ENOENT'
          ? `Command not found: ${this.input.command.executable}.`
          : `Unable to start ${this.input.command.executable}: ${execution.spawnError.message}`;
    } else if (execution.exitCode !== 0) {
      this.status = 'failed';
      this.error =
        execution.exitCode === null
          ? `Command terminated by signal ${execution.signal ?? 'unknown'}.`
          : `Command exited with code ${execution.exitCode}.`;
    } else {
      this.status = 'completed';
      this.error = null;
    }

    this.input.logger.write(`Session ${this.id} finished with status ${this.status}.`);

    if (this.error) {
      this.input.logger.write(`Error: ${this.error}`);
    }

    await this.input.logger.flush();
    this.emitStatus();

    return this.snapshot();
  }

  cancel(): boolean {
    if (!this.running) {
      return false;
    }

    this.cancelled = true;
    this.input.logger.write('Cancellation requested.');

    if (this.activeChild) {
      terminateProcessTree(this.activeChild);
    }

    return true;
  }

  get openablePath(): string | null {
    return this.finishedAt ? this.outputPath : null;
  }

  private executeCommand(): Promise<ScaffoldExecution> {
    const { executable, args } = this.input.command;

    return new Promise((resolve) => {
      let child: ChildProcess;

      try {
        const target = resolveCommandTarget(executable, args);

        child = spawn(target.executable, target.args, {
          shell: false,
          windowsHide: true,
          windowsVerbatimArguments: target.windowsVerbatimArguments,
          cwd: this.input.folder,
          detached: process.platform !== 'win32',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error) {
        resolve({
          spawnError:
            error instanceof Error ? (error as NodeJS.ErrnoException) : new Error(String(error)),
          timedOut: false,
          exitCode: null,
          signal: null,
        });
        return;
      }

      this.activeChild = child;

      const stdout = new LineBuffer();
      const stderr = new LineBuffer();
      let settled = false;
      let timedOut = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const finish = (execution: ScaffoldExecution): void => {
        if (settled) {
          return;
        }

        settled = true;

        if (timer) {
          clearTimeout(timer);
        }

        if (this.activeChild === child) {
          this.activeChild = null;
        }

        resolve(execution);
      };

      timer = setTimeout(() => {
        timedOut = true;
        this.input.logger.write(
          `Command timed out after ${this.input.timeoutMs} ms. Terminating process tree.`,
        );
        terminateProcessTree(child);
      }, this.input.timeoutMs);

      child.stdout?.on('data', (chunk: Buffer) => {
        stdout.push(chunk, (line) => this.emitOutput('stdout', line));
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        stderr.push(chunk, (line) => this.emitOutput('stderr', line));
      });

      child.on('error', (error: Error) => {
        stdout.flush((line) => this.emitOutput('stdout', line));
        stderr.flush((line) => this.emitOutput('stderr', line));
        finish({
          spawnError: error as NodeJS.ErrnoException,
          timedOut,
          exitCode: null,
          signal: null,
        });
      });

      child.on('close', (code: number | null, signal: NodeJS.Signals | null) => {
        stdout.flush((line) => this.emitOutput('stdout', line));
        stderr.flush((line) => this.emitOutput('stderr', line));
        finish({
          spawnError: null,
          timedOut,
          exitCode: code,
          signal,
        });
      });
    });
  }

  private emitOutput(stream: 'stdout' | 'stderr', rawLine: string): void {
    const line = redactSecrets(rawLine);

    if (!line.trim()) {
      return;
    }

    const event: ScaffoldOutputEvent = {
      sessionId: this.id,
      stream,
      line,
      timestamp: new Date().toISOString(),
    };

    this.input.logger.write(`${stream}: ${line}`);
    this.input.eventSink.send(IPC_CHANNELS.scaffoldOutput, event);
  }

  private emitStatus(): void {
    const event: ScaffoldStatusEvent = {
      sessionId: this.id,
      status: this.status,
      exitCode: this.exitCode,
      error: this.error,
      outputPath: this.outputPath,
      finishedAt: this.finishedAt,
    };

    this.input.eventSink.send(IPC_CHANNELS.scaffoldStatus, event);
  }

  private async resolveOutputPath(): Promise<string> {
    const info = await stat(this.input.projectPath).catch(() => null);

    return info?.isDirectory() ? this.input.projectPath : this.input.folder;
  }

  private snapshot(): ScaffoldSessionResult {
    return {
      sessionId: this.id,
      frameworkId: this.input.frameworkId,
      status: this.status,
      name: this.input.name,
      folder: this.input.folder,
      projectPath: this.input.projectPath,
      outputPath: this.outputPath,
      command: this.input.command.display,
      exitCode: this.exitCode,
      error: this.error,
      logPath: this.input.logger.path,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
    };
  }
}

export async function startScaffold(
  input: ScaffoldOptions,
  runOptions: ScaffoldRunOptions = {},
): Promise<ScaffoldSessionResult> {
  const manifest = await requireFramework(input.frameworkId);
  const command = buildScaffoldCommand(manifest, input);
  const target = await validateScaffoldTarget(input.folder, input.name);
  const logDirectory = runOptions.logDirectory ?? defaultLogDirectory();
  const createProjectDirectory = manifest.scaffold.createProjectDirectory === true;

  await mkdir(logDirectory, { recursive: true });

  if (createProjectDirectory) {
    await mkdir(target.projectPath);
  }

  const sessionId = randomUUID();
  const logPath = join(logDirectory, `scaffold-${sessionId}.log`);
  const logger = new SessionLogger(logPath);
  const controller = new ScaffoldSessionController({
    id: sessionId,
    frameworkId: manifest.id,
    name: validateScaffoldName(input.name),
    folder: target.folder,
    projectPath: target.projectPath,
    command,
    eventSink: runOptions.eventSink ?? createDefaultEventSink(),
    logger,
    timeoutMs: runOptions.timeoutMs ?? SCAFFOLD_TIMEOUT_MS,
  });

  sessions.set(controller.id, controller);

  const result = await controller.run();

  if (createProjectDirectory && result.status !== 'completed') {
    await rmdir(target.projectPath).catch(() => undefined);
  }

  return result;
}

export function cancelScaffold(sessionId: string): boolean {
  return sessions.get(sessionId)?.cancel() ?? false;
}

export async function openScaffoldFolder(sessionId: string): Promise<boolean> {
  const target = sessions.get(sessionId)?.openablePath;

  if (!target) {
    return false;
  }

  const info = await stat(target).catch(() => null);

  if (!info?.isDirectory()) {
    return false;
  }

  return (await shell.openPath(target)) === '';
}
