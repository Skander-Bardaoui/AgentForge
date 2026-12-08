import { describe, expect, it } from 'vitest';
import type {
  CheckResult,
  FrameworkCheckResult,
  FrameworkManifest,
  InstallConfirmationRequest,
  InstallStep,
  InstallSessionResult,
  InstallSessionStatus,
} from '@shared/types';
import {
  buildInstallPlan,
  createInitialInstallationState,
  installationReducer,
} from './installation-reducer';

const manifest: FrameworkManifest = {
  id: 'react',
  name: 'React',
  description: 'Component-driven interfaces.',
  category: 'frontend',
  language: 'TypeScript',
  logo: 'logo.svg',
  recommendedVersion: '19',
  requirements: [
    {
      id: 'node',
      name: 'Node.js',
      minVersion: '20.19.0',
      checkCommand: 'node --version',
      versionRegex: '(\\d+\\.\\d+\\.\\d+)',
      install: {
        windows: 'winget install OpenJS.NodeJS',
        macos: 'brew install node',
        linux: 'apt-get install nodejs',
      },
    },
    {
      id: 'npm',
      name: 'npm',
      minVersion: '10.0.0',
      checkCommand: 'npm --version',
      versionRegex: '(\\d+\\.\\d+\\.\\d+)',
      install: {
        windows: 'npm install -g npm@10',
        macos: 'npm install -g npm@10',
        linux: 'npm install -g npm@10',
      },
    },
  ],
  scaffold: { command: 'npm create vite', variables: [] },
  docs: [],
};

const check: FrameworkCheckResult = {
  frameworkId: 'react',
  platform: 'windows',
  results: [
    {
      requirementId: 'node',
      name: 'Node.js',
      status: 'installed',
      detectedVersion: '24.19.0',
      error: null,
    },
    {
      requirementId: 'npm',
      name: 'npm',
      status: 'missing',
      detectedVersion: null,
      error: 'Command not found: npm.',
    },
  ],
};

const installedCheck: CheckResult = {
  requirementId: 'npm',
  name: 'npm',
  status: 'installed',
  detectedVersion: '10.9.0',
  error: null,
};

function makeStep(overrides: Partial<InstallStep> = {}): InstallStep {
  return {
    id: 'npm',
    requirementId: 'npm',
    name: 'npm',
    command: 'npm install -g npm@10',
    status: 'pending',
    exitCode: null,
    error: null,
    check: null,
    ...overrides,
  };
}

function sessionResult(
  steps: InstallStep[],
  status: InstallSessionStatus = 'completed',
): InstallSessionResult {
  return {
    sessionId: 'session-1',
    frameworkId: 'react',
    platform: 'windows',
    status,
    steps,
    logPath: 'C:\\logs\\install.log',
    startedAt: '2026-01-01T10:20:00.000Z',
    finishedAt: '2026-01-01T10:21:00.000Z',
  };
}

const confirmation: InstallConfirmationRequest = {
  requestId: 'request-1',
  sessionId: 'session-1',
  frameworkId: 'react',
  stepId: 'npm',
  requirementId: 'npm',
  requirementName: 'npm',
  command: 'npm install -g npm@10',
};

function plannedState() {
  return installationReducer(createInitialInstallationState(), {
    type: 'plan',
    frameworkId: 'react',
    steps: [makeStep()],
  });
}

function startedState() {
  return installationReducer(plannedState(), { type: 'start', frameworkId: 'react' });
}

describe('buildInstallPlan', () => {
  it('only includes requirements that are missing or outdated', () => {
    const plan = buildInstallPlan(manifest, check, 'windows');

    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({
      id: 'npm',
      command: 'npm install -g npm@10',
      status: 'pending',
      check: { status: 'missing' },
    });
  });
});

describe('installationReducer', () => {
  it('seeds the plan and a waiting log without starting a session', () => {
    const state = plannedState();

    expect(state.phase).toBe('idle');
    expect(state.sessionId).toBeNull();
    expect(state.steps).toHaveLength(1);
    expect(state.logLines.at(-1)?.text).toBe(
      'Ready. Start the installation to run catalog commands.',
    );
  });

  it('starts a session and records the command when a step begins running', () => {
    let state = installationReducer(startedState(), {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'running' }) },
    });

    expect(state.phase).toBe('running');
    expect(state.sessionId).toBe('session-1');
    expect(state.activeStepId).toBe('npm');
    expect(state.steps[0]?.status).toBe('running');
    expect(state.logLines.at(-1)).toMatchObject({
      stream: 'system',
      text: '$ npm install -g npm@10',
    });

    state = installationReducer(state, {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'done', check: installedCheck }) },
    });

    expect(state.activeStepId).toBeNull();
    expect(state.steps[0]?.status).toBe('done');
  });

  it('appends streamed output with a timestamp and ignores foreign sessions', () => {
    let state = installationReducer(startedState(), {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'running' }) },
    });

    state = installationReducer(state, {
      type: 'output',
      event: {
        sessionId: 'session-1',
        stepId: 'npm',
        stream: 'stderr',
        line: 'npm ERR! network timeout',
        timestamp: '2026-01-01T10:20:30.000Z',
      },
    });

    expect(state.logLines.at(-1)).toMatchObject({
      stream: 'stderr',
      text: 'npm ERR! network timeout',
      timestamp: '10:20:30',
    });

    const ignored = installationReducer(state, {
      type: 'output',
      event: {
        sessionId: 'session-2',
        stepId: 'npm',
        stream: 'stdout',
        line: 'stale output',
        timestamp: '2026-01-01T10:20:31.000Z',
      },
    });

    expect(ignored).toBe(state);
  });

  it('tracks confirmations and clears them on response or session end', () => {
    let state = installationReducer(plannedState(), {
      type: 'confirm-request',
      request: confirmation,
    });

    expect(state.phase).toBe('running');
    expect(state.sessionId).toBe('session-1');
    expect(state.pendingConfirmation).toEqual(confirmation);
    expect(state.logLines.at(-1)?.text).toBe('Awaiting confirmation: npm install -g npm@10');

    state = installationReducer(state, { type: 'confirmation-responded' });
    expect(state.pendingConfirmation).toBeNull();

    state = installationReducer(state, {
      type: 'confirm-request',
      request: confirmation,
    });
    state = installationReducer(state, {
      type: 'session-status',
      event: {
        sessionId: 'session-1',
        status: 'cancelled',
        finishedAt: '2026-01-01T10:21:00.000Z',
      },
    });

    expect(state.pendingConfirmation).toBeNull();
    expect(state.phase).toBe('cancelled');
    expect(state.logLines.at(-1)?.text).toBe('Installation session cancelled.');
  });

  it('merges check results into the step and logs verification', () => {
    let state = installationReducer(startedState(), {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'running' }) },
    });

    state = installationReducer(state, {
      type: 'check-result',
      event: { sessionId: 'session-1', stepId: 'npm', check: installedCheck },
    });

    expect(state.steps[0]?.check).toEqual(installedCheck);
    expect(state.logLines.at(-1)).toMatchObject({
      stream: 'system',
      text: 'npm verified (10.9.0).',
    });

    state = installationReducer(state, {
      type: 'check-result',
      event: { sessionId: 'session-1', stepId: 'unknown', check: installedCheck },
    });

    expect(state.steps).toHaveLength(1);
  });

  it('resets a failed step back to pending when a retry starts', () => {
    let state = installationReducer(startedState(), {
      type: 'step-status',
      event: {
        sessionId: 'session-1',
        step: makeStep({ status: 'failed', exitCode: 1, error: 'Command exited with code 1.' }),
      },
    });

    expect(state.logLines.at(-1)).toMatchObject({
      stream: 'stderr',
      text: 'npm failed: Command exited with code 1.',
    });

    state = installationReducer(state, {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'pending' }) },
    });

    expect(state.steps[0]).toMatchObject({ status: 'pending', exitCode: null, error: null });
  });

  it('applies the authoritative session result and preserves the log', () => {
    let state = installationReducer(startedState(), {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'running' }) },
    });

    state = installationReducer(state, {
      type: 'session-result',
      result: sessionResult(
        [makeStep({ status: 'failed', exitCode: 1, error: 'Command exited with code 1.' })],
        'failed',
      ),
    });

    expect(state.phase).toBe('failed');
    expect(state.finishedAt).toBe('2026-01-01T10:21:00.000Z');
    expect(state.activeStepId).toBeNull();
    expect(state.steps[0]).toMatchObject({
      status: 'failed',
      error: 'Command exited with code 1.',
    });
    expect(state.logLines.length).toBeGreaterThan(0);
    expect(state.logLines.at(-1)?.text).toBe('Installation session failed.');
  });

  it('keeps the existing plan when a result contains no steps', () => {
    const state = installationReducer(startedState(), {
      type: 'session-result',
      result: sessionResult([], 'completed'),
    });

    expect(state.phase).toBe('completed');
    expect(state.steps).toHaveLength(1);
  });

  it('does not apply events from a newer or older session', () => {
    const state = installationReducer(startedState(), {
      type: 'step-status',
      event: { sessionId: 'session-1', step: makeStep({ status: 'running' }) },
    });

    const result = installationReducer(state, {
      type: 'session-result',
      result: { ...sessionResult([], 'completed'), sessionId: 'session-2' },
    });

    expect(result).toBe(state);
  });
});
