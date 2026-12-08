import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import type {
  CheckResult,
  FrameworkManifest,
  InstallCheckResultEvent,
  InstallConfirmationRequest,
  InstallDecision,
  InstallOutputEvent,
  InstallSessionResult,
  InstallSessionStatus,
  InstallSessionStatusEvent,
  InstallStep,
  InstallStepStatusEvent,
  SupportedPlatform,
} from '@shared/types';
import { getFramework } from './catalog';
import { resolveCommandTarget } from './command';
import { checkFramework, checkFrameworkRequirement, getPlatform } from './environment';
import { refreshWindowsPath } from './windows-env';

export const INSTALL_TIMEOUT_MS = 10 * 60_000;

const MAX_LINE_LENGTH = 8192;
const EXECUTABLE_PATTERN = /^[A-Za-z0-9._-]+$/;
const SHELL_METACHARACTERS = /[;&|<>`$\r\n]/;

export type InstallEventChannel =
  | typeof IPC_CHANNELS.installConfirm
  | typeof IPC_CHANNELS.installOutput
  | typeof IPC_CHANNELS.installStepStatus
  | typeof IPC_CHANNELS.installCheckResult
  | typeof IPC_CHANNELS.installSessionStatus;

export interface InstallEventSink {
  send(channel: InstallEventChannel, payload: unknown): void;
}

export interface InstallerOptions {
  eventSink?: InstallEventSink;
  logDirectory?: string;
  platform?: SupportedPlatform;
  requirementIds?: readonly string[];
  timeoutMs?: number;
}

interface ParsedCommand {
  executable: string;
  args: string[];
}

interface PendingConfirmation {
  sessionId: string;
  resolve: (decision: InstallDecision) => void;
}

interface CommandExecution {
  spawnError: NodeJS.ErrnoException | null;
  timedOut: boolean;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
}

const pendingConfirmations = new Map<string, PendingConfirmation>();
const sessions = new Map<string, InstallSessionController>();

function createDefaultEventSink(): InstallEventSink {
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
  return join(app.getPath('userData'), 'install-logs');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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

function splitCommandChain(command: string): string[] {
  const segments: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let index = 0; index < command.length; index += 1) {
    const character = command[index]!;

    if (quote) {
      if (character === quote) {
        quote = null;
      }

      current += character;
      continue;
    }

    if (character === '"' || character === "'") {
      quote = character;
      current += character;
      continue;
    }

    if (character === '&' && command[index + 1] === '&') {
      const segment = current.trim();

      if (!segment) {
        throw new Error('Install command contains an empty chained command.');
      }

      segments.push(segment);
      current = '';
      index += 1;
      continue;
    }

    if (character === '|' && command[index + 1] === '|') {
      throw new Error('Unsupported shell syntax in install command.');
    }

    current += character;
  }

  if (quote) {
    throw new Error('Install command contains an unterminated quote.');
  }

  const finalSegment = current.trim();

  if (!finalSegment) {
    throw new Error('Install command is empty.');
  }

  segments.push(finalSegment);

  return segments;
}

function tokenizeCommand(segment: string): ParsedCommand {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let tokenStarted = false;

  for (const character of segment) {
    if (quote) {
      if (character === quote) {
        quote = null;
        continue;
      }

      current += character;
      tokenStarted = true;
      continue;
    }

    if (character === '"' || character === "'") {
      quote = character;
      tokenStarted = true;
      continue;
    }

    if (/\s/.test(character)) {
      if (tokenStarted) {
        tokens.push(current);
        current = '';
        tokenStarted = false;
      }

      continue;
    }

    if (SHELL_METACHARACTERS.test(character)) {
      throw new Error('Unsupported shell syntax in install command.');
    }

    current += character;
    tokenStarted = true;
  }

  if (quote) {
    throw new Error('Install command contains an unterminated quote.');
  }

  if (tokenStarted) {
    tokens.push(current);
  }

  const executable = tokens[0];

  if (!executable) {
    throw new Error('Install command is empty.');
  }

  if (!EXECUTABLE_PATTERN.test(executable)) {
    throw new Error(`Unsupported executable "${executable}".`);
  }

  return {
    executable,
    args: tokens.slice(1),
  };
}

function parseInstallCommand(command: string): ParsedCommand[] {
  return splitCommandChain(command).map(tokenizeCommand);
}

function requestConfirmation(
  request: InstallConfirmationRequest,
  signal: AbortSignal,
  eventSink: InstallEventSink,
): Promise<InstallDecision> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve('cancel');
      return;
    }

    let settled = false;

    const finish = (decision: InstallDecision): void => {
      if (settled) {
        return;
      }

      settled = true;
      pendingConfirmations.delete(request.requestId);
      signal.removeEventListener('abort', onAbort);
      resolve(decision);
    };

    const onAbort = (): void => finish('cancel');

    pendingConfirmations.set(request.requestId, {
      sessionId: request.sessionId,
      resolve: finish,
    });
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      eventSink.send(IPC_CHANNELS.installConfirm, request);
    } catch {
      finish('cancel');
    }
  });
}

export function respondToInstallConfirmation(
  requestId: string,
  decision: InstallDecision,
): boolean {
  const pending = pendingConfirmations.get(requestId);

  if (!pending) {
    return false;
  }

  pendingConfirmations.delete(requestId);
  pending.resolve(decision);
  return true;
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

function buildInstallSteps(
  framework: FrameworkManifest,
  requirementIds: ReadonlySet<string>,
  platform: SupportedPlatform,
): InstallStep[] {
  return framework.requirements
    .filter((requirement) => requirementIds.has(requirement.id))
    .map((requirement) => ({
      id: requirement.id,
      requirementId: requirement.id,
      name: requirement.name,
      command: requirement.install[platform],
      status: 'pending',
      exitCode: null,
      error: null,
      check: null,
    }));
}

class InstallSessionController {
  readonly id = randomUUID();
  readonly startedAt = new Date().toISOString();

  private status: InstallSessionStatus = 'pending';
  private finishedAt: string | null = null;
  private cancelled = false;
  private running = false;
  private abortController = new AbortController();
  private activeChild: ChildProcess | null = null;

  constructor(
    private readonly framework: FrameworkManifest,
    readonly platform: SupportedPlatform,
    private readonly steps: InstallStep[],
    private readonly eventSink: InstallEventSink,
    private readonly logger: SessionLogger,
    private readonly timeoutMs: number,
  ) {}

  get logPath(): string {
    return this.logger.path;
  }

  async run(): Promise<InstallSessionResult> {
    this.running = true;
    this.status = 'running';
    this.logger.write(`Session ${this.id} started for ${this.framework.id} on ${this.platform}.`);

    for (const step of this.steps) {
      this.emitStep(step);
      this.logger.write(`[${step.id}] status=${step.status} command="${step.command}"`);
    }

    this.emitSessionStatus();

    try {
      for (const step of this.steps) {
        if (this.cancelled) {
          this.markSkipped(step);
          continue;
        }

        await this.runStep(step);
      }
    } finally {
      this.running = false;
      this.finalizeStatus();
      this.logger.write(`Session ${this.id} finished with status ${this.status}.`);
      await this.logger.flush();
      this.emitSessionStatus();
    }

    return this.snapshot();
  }

  async retryStep(stepId: string): Promise<InstallSessionResult> {
    if (this.running) {
      throw new Error('An install step is already running.');
    }

    if (this.cancelled) {
      throw new Error('Cannot retry a cancelled installation.');
    }

    const step = this.steps.find((entry) => entry.id === stepId);

    if (!step) {
      throw new Error(`Unknown install step "${stepId}".`);
    }

    if (step.status !== 'failed') {
      throw new Error(`Install step "${stepId}" has not failed.`);
    }

    this.running = true;
    this.status = 'running';
    this.finishedAt = null;
    this.abortController = new AbortController();
    step.status = 'pending';
    step.exitCode = null;
    step.error = null;
    step.check = null;
    this.emitStep(step);
    this.emitSessionStatus();
    this.logger.write(`Retrying step ${step.id}.`);

    try {
      await this.runStep(step);
    } finally {
      this.running = false;
      this.finalizeStatus();
      this.logger.write(`Retry for step ${step.id} finished with status ${step.status}.`);
      await this.logger.flush();
      this.emitSessionStatus();
    }

    return this.snapshot();
  }

  cancel(): boolean {
    if (!this.running) {
      return false;
    }

    this.cancelled = true;
    this.abortController.abort();
    this.logger.write('Cancellation requested.');

    if (this.activeChild) {
      terminateProcessTree(this.activeChild);
    }

    return true;
  }

  private async runStep(step: InstallStep): Promise<void> {
    if (this.cancelled) {
      this.markSkipped(step);
      return;
    }

    let commands: ParsedCommand[];

    try {
      commands = parseInstallCommand(step.command);
    } catch (error) {
      this.failStep(step, errorMessage(error));
      return;
    }

    const request: InstallConfirmationRequest = {
      requestId: randomUUID(),
      sessionId: this.id,
      frameworkId: this.framework.id,
      stepId: step.id,
      requirementId: step.requirementId,
      requirementName: step.name,
      command: step.command,
    };

    this.logger.write(`[${step.id}] Awaiting confirmation for "${step.command}".`);
    const decision = await requestConfirmation(
      request,
      this.abortController.signal,
      this.eventSink,
    );

    if (this.cancelled || decision === 'cancel') {
      this.cancelled = true;
      this.abortController.abort();
      this.markSkipped(step);
      return;
    }

    if (decision === 'skip') {
      step.status = 'skipped';
      this.emitStep(step);
      this.logger.write(`[${step.id}] Skipped by user.`);
      return;
    }

    step.status = 'running';
    step.exitCode = null;
    step.error = null;
    step.check = null;
    this.emitStep(step);

    try {
      for (const command of commands) {
        if (this.cancelled) {
          throw new Error('Installation cancelled.');
        }

        const execution = await this.executeCommand(step, command);

        if (this.cancelled) {
          throw new Error('Installation cancelled.');
        }

        if (execution.spawnError) {
          throw new Error(
            execution.spawnError.code === 'ENOENT'
              ? `Command not found: ${command.executable}.`
              : `Unable to start ${command.executable}: ${execution.spawnError.message}`,
          );
        }

        if (execution.timedOut) {
          throw new Error(`Command timed out after ${this.timeoutMs} ms.`);
        }

        if (execution.exitCode !== 0) {
          throw new Error(
            execution.exitCode === null
              ? `Command terminated by signal ${execution.signal ?? 'unknown'}.`
              : `Command exited with code ${execution.exitCode}.`,
          );
        }
      }

      await refreshWindowsPath();
      const check = await checkFrameworkRequirement(this.framework.id, step.requirementId);
      step.check = check;
      this.emitCheckResult(step, check);

      if (this.cancelled) {
        throw new Error('Installation cancelled.');
      }

      if (check.status !== 'installed') {
        throw new Error(
          `Installation finished but ${step.name} is ${check.status}.${check.error ? ` ${check.error}` : ''}`,
        );
      }

      step.status = 'done';
      step.error = null;
      this.emitStep(step);
      this.logger.write(
        `[${step.id}] Completed with ${step.name} ${check.detectedVersion ?? 'installed'}.`,
      );
    } catch (error) {
      if (this.cancelled) {
        this.failStep(step, 'Installation cancelled.');
      } else {
        this.failStep(step, errorMessage(error));
      }
    }
  }

  private executeCommand(step: InstallStep, command: ParsedCommand): Promise<CommandExecution> {
    return new Promise((resolve) => {
      this.logger.write(
        `[${step.id}] Running ${command.executable} ${command.args.join(' ')}`.trim(),
      );

      let child: ChildProcess;

      try {
        const target = resolveCommandTarget(command.executable, command.args);

        child = spawn(target.executable, target.args, {
          shell: false,
          windowsHide: true,
          windowsVerbatimArguments: target.windowsVerbatimArguments,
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

      const finish = (execution: CommandExecution): void => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);

        if (this.activeChild === child) {
          this.activeChild = null;
        }

        resolve(execution);
      };

      const timer = setTimeout(() => {
        timedOut = true;
        this.logger.write(
          `[${step.id}] Command timed out after ${this.timeoutMs} ms. Terminating process tree.`,
        );
        terminateProcessTree(child);
      }, this.timeoutMs);

      child.stdout?.on('data', (chunk: Buffer) => {
        stdout.push(chunk, (line) => this.emitOutput(step, 'stdout', line));
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        stderr.push(chunk, (line) => this.emitOutput(step, 'stderr', line));
      });

      child.on('error', (error: Error) => {
        stdout.flush((line) => this.emitOutput(step, 'stdout', line));
        stderr.flush((line) => this.emitOutput(step, 'stderr', line));
        finish({
          spawnError: error,
          timedOut,
          exitCode: null,
          signal: null,
        });
      });

      child.on('close', (code: number | null, signal: NodeJS.Signals | null) => {
        stdout.flush((line) => this.emitOutput(step, 'stdout', line));
        stderr.flush((line) => this.emitOutput(step, 'stderr', line));
        finish({
          spawnError: null,
          timedOut,
          exitCode: code,
          signal,
        });
      });
    });
  }

  private emitOutput(step: InstallStep, stream: 'stdout' | 'stderr', rawLine: string): void {
    const line = redactSecrets(rawLine);
    const event: InstallOutputEvent = {
      sessionId: this.id,
      stepId: step.id,
      stream,
      line,
      timestamp: new Date().toISOString(),
    };

    this.logger.write(`[${step.id}] ${stream}: ${line}`);
    this.eventSink.send(IPC_CHANNELS.installOutput, event);
  }

  private emitCheckResult(step: InstallStep, check: CheckResult): void {
    const event: InstallCheckResultEvent = {
      sessionId: this.id,
      stepId: step.id,
      check,
    };

    this.logger.write(
      `[${step.id}] check=${check.status} version=${check.detectedVersion ?? 'none'}`,
    );
    this.eventSink.send(IPC_CHANNELS.installCheckResult, event);
  }

  private emitStep(step: InstallStep): void {
    const event: InstallStepStatusEvent = {
      sessionId: this.id,
      step: this.cloneStep(step),
    };

    this.eventSink.send(IPC_CHANNELS.installStepStatus, event);
  }

  private emitSessionStatus(): void {
    const event: InstallSessionStatusEvent = {
      sessionId: this.id,
      status: this.status,
      finishedAt: this.finishedAt,
    };

    this.eventSink.send(IPC_CHANNELS.installSessionStatus, event);
  }

  private markSkipped(step: InstallStep): void {
    if (step.status !== 'pending') {
      return;
    }

    step.status = 'skipped';
    this.emitStep(step);
    this.logger.write(`[${step.id}] Skipped.`);
  }

  private failStep(step: InstallStep, message: string): void {
    step.status = 'failed';
    step.error = message;
    this.emitStep(step);
    this.logger.write(`[${step.id}] Failed: ${message}`);
  }

  private finalizeStatus(): void {
    this.finishedAt = new Date().toISOString();

    if (this.cancelled) {
      this.status = 'cancelled';
      return;
    }

    this.status = this.steps.some((step) => step.status === 'failed') ? 'failed' : 'completed';
  }

  private cloneStep(step: InstallStep): InstallStep {
    return {
      ...step,
      check: step.check ? { ...step.check } : null,
    };
  }

  private snapshot(): InstallSessionResult {
    return {
      sessionId: this.id,
      frameworkId: this.framework.id,
      platform: this.platform,
      status: this.status,
      steps: this.steps.map((step) => this.cloneStep(step)),
      logPath: this.logger.path,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
    };
  }
}

export async function installMissing(
  frameworkId: string,
  options: InstallerOptions = {},
): Promise<InstallSessionResult> {
  const framework = await getFramework(frameworkId);

  if (!framework) {
    throw new Error(`Unknown framework "${frameworkId}".`);
  }

  const platform = options.platform ?? getPlatform();
  const requestedIds = options.requirementIds ? new Set(options.requirementIds) : null;

  if (requestedIds) {
    const unknownIds = [...requestedIds].filter(
      (requirementId) =>
        !framework.requirements.some((requirement) => requirement.id === requirementId),
    );

    if (unknownIds.length > 0) {
      throw new Error(`Unknown requirement "${unknownIds[0]}" for framework "${framework.id}".`);
    }
  }

  const check = await checkFramework(frameworkId);
  const installRequirementIds = new Set(
    check.results
      .filter(
        (result) =>
          result.status !== 'installed' &&
          (!requestedIds || requestedIds.has(result.requirementId)),
      )
      .map((result) => result.requirementId),
  );
  const steps = buildInstallSteps(framework, installRequirementIds, platform);
  const eventSink = options.eventSink ?? createDefaultEventSink();
  const logDirectory = options.logDirectory ?? defaultLogDirectory();

  await mkdir(logDirectory, { recursive: true });

  const sessionId = randomUUID();
  const logPath = join(logDirectory, `install-${sessionId}.log`);
  const logger = new SessionLogger(logPath);
  const controller = new InstallSessionController(
    framework,
    platform,
    steps,
    eventSink,
    logger,
    options.timeoutMs ?? INSTALL_TIMEOUT_MS,
  );

  sessions.set(controller.id, controller);

  return controller.run();
}

export function cancelInstall(sessionId: string): boolean {
  return sessions.get(sessionId)?.cancel() ?? false;
}

export async function retryInstallStep(
  sessionId: string,
  stepId: string,
): Promise<InstallSessionResult> {
  const session = sessions.get(sessionId);

  if (!session) {
    throw new Error(`Unknown install session "${sessionId}".`);
  }

  return session.retryStep(stepId);
}
