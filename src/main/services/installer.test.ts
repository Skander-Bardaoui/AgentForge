import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IPC_CHANNELS } from '@shared/constants';
import type {
  InstallConfirmationRequest,
  InstallDecision,
  InstallOutputEvent,
  InstallSessionStatusEvent,
  InstallStepStatusEvent,
} from '@shared/types';
import {
  cancelInstall,
  installMissing,
  respondToInstallConfirmation,
  retryInstallStep,
  type InstallEventChannel,
  type InstallEventSink,
} from './installer';

const { spawnMock, resolveCommandTargetMock } = vi.hoisted(() => ({
  spawnMock: vi.fn(),
  resolveCommandTargetMock: vi.fn((executable: string, args: string[]) => ({
    executable,
    args,
    windowsVerbatimArguments: false,
  })),
}));

vi.mock('node:child_process', () => ({
  spawn: spawnMock,
}));

vi.mock('./command', () => ({
  resolveCommandTarget: resolveCommandTargetMock,
}));

vi.mock('electron', () => ({
  app: {
    getAppPath: () => process.cwd(),
    getPath: () => process.cwd(),
  },
  BrowserWindow: {
    getAllWindows: () => [],
  },
}));

class FakeChildProcess extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly pid = Math.floor(Math.random() * 100_000) + 1;
  readonly kill = vi.fn(() => {
    queueMicrotask(() => this.emit('close', null, 'SIGTERM'));
    return true;
  });
}

interface CapturedEvent {
  channel: InstallEventChannel;
  payload: unknown;
}

type SpawnResponder = (executable: string, args: string[], child: FakeChildProcess) => void;

const temporaryDirectories: string[] = [];
let events: CapturedEvent[] = [];
let decision: InstallDecision = 'confirm';

function respondToSpawn(responder: SpawnResponder): void {
  spawnMock.mockImplementation((executable: string, args: string[]) => {
    const child = new FakeChildProcess();
    queueMicrotask(() => responder(executable, args, child));
    return child as unknown as ChildProcess;
  });
}

function versionOutput(child: FakeChildProcess, output: string): void {
  child.stdout.emit('data', output);
  child.emit('close', 0, null);
}

function createEventSink(): InstallEventSink {
  return {
    send: (channel, payload) => {
      events.push({ channel, payload });

      if (channel === IPC_CHANNELS.installConfirm) {
        const request = payload as InstallConfirmationRequest;

        queueMicrotask(() => {
          respondToInstallConfirmation(request.requestId, decision);
        });
      }
    },
  };
}

function confirmations(): InstallConfirmationRequest[] {
  return events
    .filter((event) => event.channel === IPC_CHANNELS.installConfirm)
    .map((event) => event.payload as InstallConfirmationRequest);
}

function stepStatuses(): InstallStepStatusEvent[] {
  return events
    .filter((event) => event.channel === IPC_CHANNELS.installStepStatus)
    .map((event) => event.payload as InstallStepStatusEvent);
}

function outputEvents(): InstallOutputEvent[] {
  return events
    .filter((event) => event.channel === IPC_CHANNELS.installOutput)
    .map((event) => event.payload as InstallOutputEvent);
}

function sessionStatuses(): InstallSessionStatusEvent[] {
  return events
    .filter((event) => event.channel === IPC_CHANNELS.installSessionStatus)
    .map((event) => event.payload as InstallSessionStatusEvent);
}

async function createLogDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'agentforge-install-'));
  temporaryDirectories.push(directory);
  return directory;
}

function installReact(logDirectory: string): ReturnType<typeof installMissing> {
  return installMissing('react', {
    eventSink: createEventSink(),
    logDirectory,
    platform: 'windows',
  });
}

beforeEach(() => {
  events = [];
  decision = 'confirm';
  spawnMock.mockReset();
  resolveCommandTargetMock.mockReset();
  resolveCommandTargetMock.mockImplementation((executable, args) => ({
    executable,
    args,
    windowsVerbatimArguments: false,
  }));
});

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe('installMissing', () => {
  it('confirms each command, streams output, rechecks, and writes a session log', async () => {
    const logDirectory = await createLogDirectory();
    let nodeChecks = 0;

    respondToSpawn((executable, args, child) => {
      if (executable === 'node') {
        nodeChecks += 1;
        if (nodeChecks === 1) {
          child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
        } else {
          versionOutput(child, 'v20.19.0');
        }
        return;
      }

      if (executable === 'npm') {
        versionOutput(child, '10.9.0');
        return;
      }

      expect(executable).toBe('winget');
      expect(args).toEqual(['install', '--id', 'OpenJS.NodeJS.LTS', '--exact']);
      child.stdout.emit('data', 'Installing Node.js\nAuthorization: Bearer super-secret-token\n');
      child.stderr.emit('data', 'Download warning\n');
      child.emit('close', 0, null);
    });

    const result = await installReact(logDirectory);

    expect(result.status).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0]).toMatchObject({
      id: 'node',
      requirementId: 'node',
      status: 'done',
      error: null,
      check: {
        status: 'installed',
        detectedVersion: '20.19.0',
      },
    });
    expect(confirmations()).toEqual([
      expect.objectContaining({
        frameworkId: 'react',
        stepId: 'node',
        command: 'winget install --id OpenJS.NodeJS.LTS --exact',
      }),
    ]);
    expect(stepStatuses().map((event) => event.step.status)).toEqual([
      'pending',
      'running',
      'done',
    ]);
    expect(outputEvents().map((event) => `${event.stream}:${event.line}`)).toEqual([
      'stdout:Installing Node.js',
      'stdout:Authorization: [redacted]',
      'stderr:Download warning',
    ]);
    expect(outputEvents().map((event) => event.line)).not.toContain('super-secret-token');
    expect(sessionStatuses().map((event) => event.status)).toEqual(['running', 'completed']);
    expect(spawnMock).toHaveBeenCalledWith(
      'winget',
      ['install', '--id', 'OpenJS.NodeJS.LTS', '--exact'],
      expect.objectContaining({ shell: false, windowsHide: true }),
    );
    expect(resolveCommandTargetMock).toHaveBeenCalledWith('winget', [
      'install',
      '--id',
      'OpenJS.NodeJS.LTS',
      '--exact',
    ]);

    const log = await readFile(result.logPath, 'utf8');

    expect(log).toContain('Session');
    expect(log).toContain('winget install --id OpenJS.NodeJS.LTS --exact');
    expect(log).toContain('stdout: Authorization: [redacted]');
    expect(log).toContain('check=installed');
    expect(log).not.toContain('super-secret-token');
  });

  it('runs a Windows batch shim install target and rechecks through the resolver', async () => {
    const logDirectory = await createLogDirectory();
    const batchTarget = {
      executable: 'C:\\Windows\\System32\\cmd.exe',
      args: [
        '/d',
        '/v:off',
        '/s',
        '/c',
        '""C:\\Users\\me\\AppData\\Roaming\\npm\\npm.cmd" "install" "--global" "npm@10""',
      ],
      windowsVerbatimArguments: true,
    };
    let npmChecks = 0;

    resolveCommandTargetMock.mockImplementation((executable, args) =>
      executable === 'npm' && args[0] === 'install'
        ? batchTarget
        : { executable, args, windowsVerbatimArguments: false },
    );

    respondToSpawn((executable, args, child) => {
      if (executable === 'node') {
        versionOutput(child, 'v20.19.0');
        return;
      }

      if (executable === 'npm') {
        npmChecks += 1;

        if (npmChecks === 1) {
          child.emit('error', Object.assign(new Error('spawn npm ENOENT'), { code: 'ENOENT' }));
        } else {
          versionOutput(child, '10.9.0');
        }

        return;
      }

      expect(executable).toBe(batchTarget.executable);
      expect(args).toEqual(batchTarget.args);
      child.stdout.emit('data', 'changed 1 package\n');
      child.emit('close', 0, null);
    });

    const result = await installReact(logDirectory);

    expect(result.status).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0]).toMatchObject({
      id: 'npm',
      status: 'done',
      error: null,
      check: {
        status: 'installed',
        detectedVersion: '10.9.0',
      },
    });
    expect(confirmations()).toEqual([
      expect.objectContaining({
        stepId: 'npm',
        command: 'npm install --global npm@10',
      }),
    ]);
    expect(resolveCommandTargetMock).toHaveBeenCalledWith('npm', ['install', '--global', 'npm@10']);
    expect(spawnMock).toHaveBeenCalledWith(
      batchTarget.executable,
      batchTarget.args,
      expect.objectContaining({
        shell: false,
        windowsVerbatimArguments: true,
      }),
    );
  });

  it('limits a scoped install to the requested missing requirement', async () => {
    const logDirectory = await createLogDirectory();
    let nodeChecks = 0;

    respondToSpawn((executable, _args, child) => {
      if (executable === 'node') {
        nodeChecks += 1;
        if (nodeChecks === 1) {
          child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
        } else {
          versionOutput(child, 'v20.19.0');
        }
        return;
      }

      if (executable === 'npm') {
        child.emit('error', Object.assign(new Error('spawn npm ENOENT'), { code: 'ENOENT' }));
        return;
      }

      expect(executable).toBe('winget');
      child.emit('close', 0, null);
    });

    const result = await installMissing('react', {
      eventSink: createEventSink(),
      logDirectory,
      platform: 'windows',
      requirementIds: ['node'],
    });

    expect(result.status).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0]).toMatchObject({ id: 'node', status: 'done' });
    expect(confirmations()).toEqual([
      expect.objectContaining({ frameworkId: 'react', requirementId: 'node' }),
    ]);
  });

  it('rejects unknown requirement IDs before checking the environment', async () => {
    const logDirectory = await createLogDirectory();

    await expect(
      installMissing('react', {
        eventSink: createEventSink(),
        logDirectory,
        platform: 'windows',
        requirementIds: ['unknown-tool'],
      }),
    ).rejects.toThrow('Unknown requirement "unknown-tool" for framework "react".');

    expect(spawnMock).not.toHaveBeenCalled();
  });

  it('does not run a skipped step', async () => {
    const logDirectory = await createLogDirectory();
    decision = 'skip';

    respondToSpawn((executable, _args, child) => {
      if (executable === 'node') {
        child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
        return;
      }

      versionOutput(child, '10.9.0');
    });

    const result = await installReact(logDirectory);

    expect(result.status).toBe('completed');
    expect(result.steps[0]).toMatchObject({
      id: 'node',
      status: 'skipped',
      error: null,
      check: null,
    });
    expect(confirmations()).toHaveLength(1);
    expect(spawnMock.mock.calls.map((call) => call[0])).not.toContain('winget');
  });

  it('cancels before running when the user declines at confirmation', async () => {
    const logDirectory = await createLogDirectory();
    decision = 'cancel';

    respondToSpawn((executable, _args, child) => {
      if (executable === 'node') {
        child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
        return;
      }

      versionOutput(child, '10.9.0');
    });

    const result = await installReact(logDirectory);

    expect(result.status).toBe('cancelled');
    expect(result.steps[0]).toMatchObject({
      id: 'node',
      status: 'skipped',
      error: null,
    });
    expect(sessionStatuses().map((event) => event.status)).toEqual(['running', 'cancelled']);
    expect(spawnMock.mock.calls.map((call) => call[0])).not.toContain('winget');
  });

  it('retries a failed step and reports the post-install check', async () => {
    const logDirectory = await createLogDirectory();
    let nodeChecks = 0;
    let wingetCalls = 0;

    respondToSpawn((executable, _args, child) => {
      if (executable === 'node') {
        nodeChecks += 1;
        if (nodeChecks === 1) {
          child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
        } else {
          versionOutput(child, 'v20.19.0');
        }
        return;
      }

      if (executable === 'npm') {
        versionOutput(child, '10.9.0');
        return;
      }

      wingetCalls += 1;

      if (wingetCalls === 1) {
        child.stderr.emit('data', 'Installer failed.\n');
        child.emit('close', 1, null);
        return;
      }

      child.stdout.emit('data', 'Installed Node.js\n');
      child.emit('close', 0, null);
    });

    const result = await installReact(logDirectory);

    expect(result.status).toBe('failed');
    expect(result.steps[0]).toMatchObject({
      id: 'node',
      status: 'failed',
      error: 'Command exited with code 1.',
    });

    const retried = await retryInstallStep(result.sessionId, 'node');

    expect(retried.status).toBe('completed');
    expect(retried.steps[0]).toMatchObject({
      id: 'node',
      status: 'done',
      error: null,
      check: {
        status: 'installed',
        detectedVersion: '20.19.0',
      },
    });
    expect(confirmations()).toHaveLength(2);
    expect(wingetCalls).toBe(2);
  });

  it('installs Python before Django and verifies both', async () => {
    const logDirectory = await createLogDirectory();
    let pythonCheckCount = 0;
    let djangoCheckCount = 0;
    const commands: string[] = [];

    respondToSpawn((executable, args, child) => {
      const command = args.join(' ');

      if (command === '--version') {
        pythonCheckCount += 1;

        if (pythonCheckCount === 1) {
          child.emit(
            'error',
            Object.assign(new Error(`spawn ${executable} ENOENT`), { code: 'ENOENT' }),
          );
          return;
        }

        versionOutput(child, 'Python 3.12.8');
        return;
      }

      if (command === '-m django --version') {
        djangoCheckCount += 1;

        if (djangoCheckCount === 1) {
          child.emit(
            'error',
            Object.assign(new Error(`spawn ${executable} ENOENT`), { code: 'ENOENT' }),
          );
          return;
        }

        versionOutput(child, '5.2.20');
        return;
      }

      commands.push([executable, ...args].join(' '));

      if (executable === 'winget') {
        expect(args).toEqual([
          'install',
          '--id',
          'Python.Python.3.12',
          '--exact',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ]);
      }

      child.emit('close', 0, null);
    });

    const result = await installMissing('django', {
      eventSink: createEventSink(),
      logDirectory,
      platform: 'windows',
    });

    expect(result.status).toBe('completed');
    expect(result.steps.map((step) => step.id)).toEqual(['python', 'django']);
    expect(result.steps[0]).toMatchObject({
      id: 'python',
      status: 'done',
      check: { status: 'installed', detectedVersion: '3.12.8' },
    });
    expect(result.steps[1]).toMatchObject({
      id: 'django',
      status: 'done',
      check: { status: 'installed', detectedVersion: '5.2.20' },
    });
    expect(confirmations()).toHaveLength(2);
    expect(commands.join('\n')).toContain('django~=5.2.0');
    expect(commands.join('\n')).toContain('Python.Python.3.12');
  });

  it.runIf(process.platform === 'win32')(
    'kills the process tree when an active install is cancelled',
    async () => {
      const logDirectory = await createLogDirectory();
      let installChild: FakeChildProcess | undefined;
      let taskkillArgs: string[] | undefined;
      const installStarted = new Promise<FakeChildProcess>((resolve) => {
        respondToSpawn((executable, args, child) => {
          if (executable === 'node') {
            child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
            return;
          }

          if (executable === 'npm') {
            versionOutput(child, '10.9.0');
            return;
          }

          if (executable === 'taskkill') {
            taskkillArgs = args;
            child.emit('exit', 0, null);
            child.emit('close', 0, null);
            queueMicrotask(() => installChild?.emit('close', null, 'SIGTERM'));
            return;
          }

          installChild = child;
          resolve(child);
        });
      });

      const pending = installReact(logDirectory);
      const child = await installStarted;
      const request = confirmations()[0];

      expect(request).toBeDefined();
      expect(cancelInstall(request?.sessionId ?? '')).toBe(true);

      const result = await pending;

      expect(result.status).toBe('cancelled');
      expect(result.steps[0]).toMatchObject({
        id: 'node',
        status: 'failed',
        error: 'Installation cancelled.',
      });
      expect(taskkillArgs).toEqual(['/pid', String(child.pid), '/T', '/F']);
    },
  );
});
