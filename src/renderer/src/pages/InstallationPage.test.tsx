import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AgentForgeApi,
  CheckResult,
  InstallCheckResultEvent,
  InstallConfirmationRequest,
  InstallOutputEvent,
  InstallSessionResult,
  InstallSessionStatusEvent,
  InstallStep,
  InstallStepStatusEvent,
} from '@shared/types';
import { InstallationPage } from './InstallationPage';
import { toFrameworkOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { TEST_MANIFESTS, createTestApi, makeCheckResult } from '@renderer/test/api-mock';

function requireReactManifest(): (typeof TEST_MANIFESTS)[number] {
  const manifest = TEST_MANIFESTS.find((framework) => framework.id === 'react');

  if (!manifest) {
    throw new Error('React test manifest is required.');
  }

  return manifest;
}

const reactManifest = requireReactManifest();

const installedCheck: CheckResult = {
  requirementId: 'npm',
  name: 'npm',
  status: 'installed',
  detectedVersion: '10.9.0',
  error: null,
};

function step(overrides: Partial<InstallStep> = {}): InstallStep {
  return {
    id: 'npm',
    requirementId: 'npm',
    name: 'npm',
    command: 'winget install npm',
    status: 'pending',
    exitCode: null,
    error: null,
    check: null,
    ...overrides,
  };
}

interface InstallHarness {
  api: AgentForgeApi;
  start: ReturnType<typeof vi.fn>;
  respond: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
  pushConfirm: (request: InstallConfirmationRequest) => void;
  pushOutput: (event: InstallOutputEvent) => void;
  pushStepStatus: (event: InstallStepStatusEvent) => void;
  pushCheckResult: (event: InstallCheckResultEvent) => void;
  pushSessionStatus: (event: InstallSessionStatusEvent) => void;
  resolveStart: (result: InstallSessionResult) => void;
}

function createInstallHarness(): InstallHarness {
  const base = createTestApi({
    checks: {
      react: makeCheckResult(reactManifest, { npm: 'missing' }),
    },
  });
  const confirmListeners: ((request: InstallConfirmationRequest) => void)[] = [];
  const outputListeners: ((event: InstallOutputEvent) => void)[] = [];
  const stepListeners: ((event: InstallStepStatusEvent) => void)[] = [];
  const checkListeners: ((event: InstallCheckResultEvent) => void)[] = [];
  const sessionListeners: ((event: InstallSessionStatusEvent) => void)[] = [];

  let resolveStart: ((result: InstallSessionResult) => void) | null = null;
  const startResult = new Promise<InstallSessionResult>((resolve) => {
    resolveStart = resolve;
  });

  const start = vi.fn(() => startResult);
  const respond = vi.fn(async () => true);
  const cancel = vi.fn(async () => true);
  const retryStep = vi.fn(async () => startResult);

  const api: AgentForgeApi = {
    ...base,
    install: {
      ...base.install,
      start,
      respond,
      cancel,
      retryStep,
      onConfirm: (listener) => {
        confirmListeners.push(listener);
        return () => undefined;
      },
      onOutput: (listener) => {
        outputListeners.push(listener);
        return () => undefined;
      },
      onStepStatus: (listener) => {
        stepListeners.push(listener);
        return () => undefined;
      },
      onCheckResult: (listener) => {
        checkListeners.push(listener);
        return () => undefined;
      },
      onSessionStatus: (listener) => {
        sessionListeners.push(listener);
        return () => undefined;
      },
    },
  };

  return {
    api,
    start,
    respond,
    cancel,
    pushConfirm: (request) => {
      for (const listener of confirmListeners) {
        listener(request);
      }
    },
    pushOutput: (event) => {
      for (const listener of outputListeners) {
        listener(event);
      }
    },
    pushStepStatus: (event) => {
      for (const listener of stepListeners) {
        listener(event);
      }
    },
    pushCheckResult: (event) => {
      for (const listener of checkListeners) {
        listener(event);
      }
    },
    pushSessionStatus: (event) => {
      for (const listener of sessionListeners) {
        listener(event);
      }
    },
    resolveStart: (result) => {
      resolveStart?.(result);
    },
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/installation']}>
      <InstallationPage />
    </MemoryRouter>,
  );
}

describe('InstallationPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useWorkspaceStore.setState({
      selectedFramework: toFrameworkOption(reactManifest),
      selectedAgent: null,
      settings: {
        themeSource: 'system',
        language: 'en',
      },
      completedSteps: ['framework', 'environment'],
      searchOpen: false,
    });
  });

  it('streams step updates and output through the summary', async () => {
    const harness = createInstallHarness();
    window.agentForge = harness.api;

    renderPage();

    expect(await screen.findByText('winget install npm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start installation' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start installation' }));
    await waitFor(() => expect(harness.start).toHaveBeenCalledWith('react'));

    const request: InstallConfirmationRequest = {
      requestId: 'request-1',
      sessionId: 'session-1',
      frameworkId: 'react',
      stepId: 'npm',
      requirementId: 'npm',
      requirementName: 'npm',
      command: 'winget install npm',
    };

    act(() => {
      harness.pushStepStatus({ sessionId: 'session-1', step: step({ status: 'running' }) });
      harness.pushConfirm(request);
    });

    expect(await screen.findByRole('dialog', { name: 'Run command?' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Run command' }));
    await waitFor(() => expect(harness.respond).toHaveBeenCalledWith('request-1', 'confirm'));

    act(() => {
      harness.pushOutput({
        sessionId: 'session-1',
        stepId: 'npm',
        stream: 'stdout',
        line: 'added 1 package',
        timestamp: '2026-01-01T10:20:30.000Z',
      });
      harness.pushCheckResult({ sessionId: 'session-1', stepId: 'npm', check: installedCheck });
      harness.pushStepStatus({
        sessionId: 'session-1',
        step: step({ status: 'done', exitCode: 0, check: installedCheck }),
      });
      harness.pushSessionStatus({
        sessionId: 'session-1',
        status: 'completed',
        finishedAt: '2026-01-01T10:21:00.000Z',
      });
    });

    await act(async () => {
      harness.resolveStart({
        sessionId: 'session-1',
        frameworkId: 'react',
        platform: 'windows',
        status: 'completed',
        steps: [step({ status: 'done', exitCode: 0, check: installedCheck })],
        logPath: 'C:\\logs\\install.log',
        startedAt: '2026-01-01T10:20:00.000Z',
        finishedAt: '2026-01-01T10:21:00.000Z',
      });
    });

    expect(
      await screen.findByRole('heading', { name: 'Installation complete' }),
    ).toBeInTheDocument();
    expect(screen.getByText('added 1 package')).toBeInTheDocument();
    expect(screen.getAllByText('10.9.0').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Continue to project' })).toBeInTheDocument();
  });

  it('sends the cancel decision from the confirmation modal', async () => {
    const harness = createInstallHarness();
    window.agentForge = harness.api;

    renderPage();
    await screen.findByText('winget install npm');

    fireEvent.click(screen.getByRole('button', { name: 'Start installation' }));

    act(() => {
      harness.pushStepStatus({ sessionId: 'session-1', step: step({ status: 'running' }) });
      harness.pushConfirm({
        requestId: 'request-1',
        sessionId: 'session-1',
        frameworkId: 'react',
        stepId: 'npm',
        requirementId: 'npm',
        requirementName: 'npm',
        command: 'winget install npm',
      });
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(harness.respond).toHaveBeenCalledWith('request-1', 'cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
