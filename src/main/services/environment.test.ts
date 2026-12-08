import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  },
}));

import type { FrameworkRequirement } from '@shared/types';
import { checkFramework, detectPlatform, getPlatform, selectCheckCommand } from './environment';

class FakeChildProcess extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly kill = vi.fn(() => true);
}

type SpawnResponder = (executable: string, args: string[], child: FakeChildProcess) => void;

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

beforeEach(() => {
  spawnMock.mockReset();
  resolveCommandTargetMock.mockReset();
  resolveCommandTargetMock.mockImplementation((executable, args) => ({
    executable,
    args,
    windowsVerbatimArguments: false,
  }));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('platform detection', () => {
  it('maps supported Node platforms to catalog platforms', () => {
    expect(detectPlatform('win32')).toBe('windows');
    expect(detectPlatform('darwin')).toBe('macos');
    expect(detectPlatform('linux')).toBe('linux');
    expect(() => detectPlatform('freebsd' as NodeJS.Platform)).toThrow(
      'Unsupported platform: freebsd.',
    );
  });

  it('exposes the current platform', () => {
    expect(['windows', 'macos', 'linux']).toContain(getPlatform());
  });
});

describe('selectCheckCommand', () => {
  const requirement: FrameworkRequirement = {
    id: 'python',
    name: 'Python',
    minVersion: '3.10.0',
    checkCommand: 'python3 --version',
    checkCommands: { windows: 'python --version' },
    versionRegex: 'Python (\\d+\\.\\d+\\.\\d+)',
    install: {
      windows: 'winget install --id Python.Python.3.12 --exact',
      macos: 'brew install python@3.12',
      linux: 'sudo apt-get install -y python3',
    },
  };

  it('uses the platform-specific override when present', () => {
    expect(selectCheckCommand(requirement, 'windows')).toBe('python --version');
  });

  it('falls back to the shared check command', () => {
    expect(selectCheckCommand(requirement, 'macos')).toBe('python3 --version');
    expect(selectCheckCommand(requirement, 'linux')).toBe('python3 --version');
  });
});

describe('checkFramework', () => {
  it('reports installed requirements and extracts versions', async () => {
    respondToSpawn((executable, args, child) => {
      expect(executable).toBe('java');
      expect(args).toEqual(['-version']);
      child.stderr.emit('data', 'openjdk version "21.0.5" 2024-10-15');
      child.emit('close', 0, null);
    });

    const result = await checkFramework('spring-boot');

    expect(result.frameworkId).toBe('spring-boot');
    expect(result.results).toEqual([
      {
        requirementId: 'jdk',
        name: 'JDK',
        status: 'installed',
        detectedVersion: '21.0.5',
        error: null,
      },
    ]);
    expect(spawnMock).toHaveBeenCalledWith(
      'java',
      ['-version'],
      expect.objectContaining({ shell: false, windowsHide: true }),
    );
    expect(resolveCommandTargetMock).toHaveBeenCalledWith('java', ['-version']);
  });

  it('executes a resolved Windows batch shim target', async () => {
    const batchTarget = {
      executable: 'C:\\Windows\\System32\\cmd.exe',
      args: [
        '/d',
        '/v:off',
        '/s',
        '/c',
        '""C:\\Users\\me\\AppData\\Roaming\\npm\\npm.cmd" "--version""',
      ],
      windowsVerbatimArguments: true,
    };

    resolveCommandTargetMock.mockImplementation((executable, args) =>
      executable === 'npm' ? batchTarget : { executable, args, windowsVerbatimArguments: false },
    );

    respondToSpawn((executable, args, child) => {
      if (executable === 'node') {
        child.stdout.emit('data', 'v24.19.0');
      } else {
        expect(executable).toBe(batchTarget.executable);
        expect(args).toEqual(batchTarget.args);
        child.stdout.emit('data', '11.17.0');
      }

      child.emit('close', 0, null);
    });

    const result = await checkFramework('react');

    expect(result.results).toEqual([
      expect.objectContaining({
        requirementId: 'node',
        status: 'installed',
        detectedVersion: '24.19.0',
      }),
      expect.objectContaining({
        requirementId: 'npm',
        status: 'installed',
        detectedVersion: '11.17.0',
      }),
    ]);
    expect(spawnMock).toHaveBeenCalledWith(
      batchTarget.executable,
      batchTarget.args,
      expect.objectContaining({
        shell: false,
        windowsVerbatimArguments: true,
      }),
    );
  });

  it('reports outdated requirements', async () => {
    respondToSpawn((executable, _args, child) => {
      versionOutput(child, executable === 'node' ? 'v18.0.0' : '9.0.0');
    });

    const result = await checkFramework('react');

    expect(result.results).toEqual([
      expect.objectContaining({
        requirementId: 'node',
        status: 'outdated',
        detectedVersion: '18.0.0',
        error: null,
      }),
      expect.objectContaining({
        requirementId: 'npm',
        status: 'outdated',
        detectedVersion: '9.0.0',
        error: null,
      }),
    ]);
  });

  it('extracts versions from ANSI-colored output', async () => {
    respondToSpawn((executable, _args, child) => {
      if (executable === 'php') {
        versionOutput(child, '\u001b[32mPHP\u001b[39m 8.2.12 (C:\\php\\php.exe)');
      } else {
        expect(executable).toBe('composer');
        versionOutput(
          child,
          '\u001b[32mComposer\u001b[39m version \u001b[33m2.8.8\u001b[39m 2025-04-04',
        );
      }
    });

    const result = await checkFramework('laravel');

    expect(result.results).toEqual([
      expect.objectContaining({
        requirementId: 'php',
        status: 'installed',
        detectedVersion: '8.2.12',
      }),
      expect.objectContaining({
        requirementId: 'composer',
        status: 'installed',
        detectedVersion: '2.8.8',
      }),
    ]);
  });

  it('reports missing executables', async () => {
    respondToSpawn((_executable, _args, child) => {
      child.emit('error', Object.assign(new Error('spawn node ENOENT'), { code: 'ENOENT' }));
    });

    const result = await checkFramework('react');

    expect(result.results).toEqual([
      expect.objectContaining({
        requirementId: 'node',
        status: 'missing',
        detectedVersion: null,
        error: 'Command not found: node.',
      }),
      expect.objectContaining({
        requirementId: 'npm',
        status: 'missing',
        detectedVersion: null,
        error: 'Command not found: npm.',
      }),
    ]);
  });

  it('reports a non-zero exit code as missing', async () => {
    respondToSpawn((_executable, _args, child) => {
      child.stderr.emit('data', 'The command failed.');
      child.emit('close', 1, null);
    });

    const result = await checkFramework('react');

    expect(result.results[0]).toMatchObject({
      requirementId: 'node',
      status: 'missing',
      detectedVersion: null,
      error: 'Command exited with code 1.',
    });
  });

  it('times out after ten seconds and terminates the child process', async () => {
    vi.useFakeTimers();
    const children: FakeChildProcess[] = [];

    spawnMock.mockImplementation(() => {
      const child = new FakeChildProcess();
      children.push(child);
      return child as unknown as ChildProcess;
    });

    const pending = checkFramework('react');
    await vi.advanceTimersByTimeAsync(10_000);
    const result = await pending;

    expect(result.results).toEqual([
      expect.objectContaining({
        requirementId: 'node',
        status: 'missing',
        error: `Command timed out after 10000 ms.`,
      }),
      expect.objectContaining({
        requirementId: 'npm',
        status: 'missing',
        error: `Command timed out after 10000 ms.`,
      }),
    ]);
    expect(children).toHaveLength(2);
    expect(children.every((child) => child.kill.mock.calls.length === 1)).toBe(true);
  });

  it('rejects an unknown framework without spawning a command', async () => {
    await expect(checkFramework('missing-framework')).rejects.toThrow(
      'Unknown framework "missing-framework".',
    );
    expect(spawnMock).not.toHaveBeenCalled();
  });
});
