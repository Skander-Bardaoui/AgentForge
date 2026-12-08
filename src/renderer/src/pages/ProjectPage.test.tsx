import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AgentForgeApi,
  FrameworkManifest,
  ScaffoldOptions,
  ScaffoldOutputEvent,
  ScaffoldSessionResult,
  ScaffoldStatusEvent,
} from '@shared/types';
import { ProjectPage } from './ProjectPage';
import { toFrameworkOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { TEST_MANIFESTS, createTestApi } from '@renderer/test/api-mock';

function requireReactManifest(): (typeof TEST_MANIFESTS)[number] {
  const manifest = TEST_MANIFESTS.find((framework) => framework.id === 'react');

  if (!manifest) {
    throw new Error('React test manifest is required.');
  }

  return manifest;
}

const reactManifest = requireReactManifest();

const scaffoldManifest: FrameworkManifest = {
  ...reactManifest,
  scaffold: {
    command:
      'npm create vite@latest {{projectName}} -- --template {{template}} --group {{groupId}}',
    variables: [
      {
        name: 'projectName',
        description: 'Project directory name.',
        default: 'agentforge-web',
        required: true,
      },
      {
        name: 'template',
        description: 'Vite template name.',
        default: 'react-ts',
      },
      {
        name: 'groupId',
        description: 'Maven group ID.',
        default: 'com.example',
      },
    ],
  },
};

interface ScaffoldHarness {
  api: AgentForgeApi;
  start: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
  openFolder: ReturnType<typeof vi.fn>;
  pickFolder: ReturnType<typeof vi.fn>;
  pushOutput: (event: ScaffoldOutputEvent) => void;
  pushStatus: (event: ScaffoldStatusEvent) => void;
  resolveStart: (result: ScaffoldSessionResult) => void;
}

function createScaffoldHarness(): ScaffoldHarness {
  const base = createTestApi({ frameworks: [scaffoldManifest] });
  const outputListeners: ((event: ScaffoldOutputEvent) => void)[] = [];
  const statusListeners: ((event: ScaffoldStatusEvent) => void)[] = [];
  let resolveStart: ((result: ScaffoldSessionResult) => void) | null = null;
  const startResult = new Promise<ScaffoldSessionResult>((resolve) => {
    resolveStart = resolve;
  });

  const pickFolder = vi.fn(async () => 'C:\\projects');
  const preview = vi.fn(async (options: ScaffoldOptions) => ({
    command: `npm create vite@latest ${options.name} -- --template ${options.options.template ?? ''}`,
    projectPath: `${options.folder}\\${options.name}`,
  }));
  const start = vi.fn(() => startResult);
  const cancel = vi.fn(async () => true);
  const openFolder = vi.fn(async () => true);

  const api: AgentForgeApi = {
    ...base,
    scaffold: {
      ...base.scaffold,
      pickFolder,
      preview,
      start,
      cancel,
      openFolder,
      onOutput: (listener) => {
        outputListeners.push(listener);
        return () => undefined;
      },
      onStatus: (listener) => {
        statusListeners.push(listener);
        return () => undefined;
      },
    },
  };

  return {
    api,
    start,
    cancel,
    openFolder,
    pickFolder,
    pushOutput: (event) => {
      for (const listener of outputListeners) {
        listener(event);
      }
    },
    pushStatus: (event) => {
      for (const listener of statusListeners) {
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
    <MemoryRouter initialEntries={['/project']}>
      <ProjectPage />
    </MemoryRouter>,
  );
}

async function chooseFolder(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
  await waitFor(() => expect(screen.getByLabelText('Location')).toHaveValue('C:\\projects'));
}

describe('ProjectPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useWorkspaceStore.setState({
      selectedFramework: toFrameworkOption(reactManifest),
      selectedAgent: null,
      settings: {
        themeSource: 'system',
        language: 'en',
      },
      completedSteps: ['framework', 'environment', 'installation'],
      searchOpen: false,
    });
  });

  it('builds the command, streams output, and opens the created folder', async () => {
    const harness = createScaffoldHarness();
    window.agentForge = harness.api;

    renderPage();

    const nameInput = await screen.findByLabelText('Project name');
    const createButton = screen.getByRole('button', { name: 'Create project' });

    expect(nameInput).toHaveValue('agentforge-web');
    expect(screen.getByLabelText('Group / package id')).toHaveValue('com.example');
    expect(screen.getByLabelText('Template')).toHaveValue('react-ts');
    expect(createButton).toBeDisabled();

    await chooseFolder();

    fireEvent.change(nameInput, { target: { value: 'billing-web' } });
    fireEvent.change(screen.getByLabelText('Template'), { target: { value: 'react-swc-ts' } });

    await waitFor(() => expect(createButton).toBeEnabled());
    expect(
      screen.getByText(/npm create vite@latest billing-web -- --template react-swc-ts/),
    ).toBeInTheDocument();

    fireEvent.click(createButton);

    await waitFor(() =>
      expect(harness.start).toHaveBeenCalledWith({
        frameworkId: 'react',
        name: 'billing-web',
        folder: 'C:\\projects',
        groupId: 'com.example',
        options: {
          template: 'react-swc-ts',
        },
      }),
    );

    act(() => {
      harness.pushStatus({
        sessionId: 'session-1',
        status: 'running',
        exitCode: null,
        error: null,
        outputPath: 'C:\\projects',
        finishedAt: null,
      });
      harness.pushOutput({
        sessionId: 'session-1',
        stream: 'stdout',
        line: 'Scaffolded 18 files',
        timestamp: '2026-01-01T10:20:30.000Z',
      });
    });

    await act(async () => {
      harness.resolveStart({
        sessionId: 'session-1',
        frameworkId: 'react',
        status: 'completed',
        name: 'billing-web',
        folder: 'C:\\projects',
        projectPath: 'C:\\projects\\billing-web',
        outputPath: 'C:\\projects\\billing-web',
        command:
          'npm create vite@latest billing-web -- --template react-swc-ts --group com.example',
        exitCode: 0,
        error: null,
        logPath: 'C:\\logs\\scaffold.log',
        startedAt: '2026-01-01T10:20:00.000Z',
        finishedAt: '2026-01-01T10:21:00.000Z',
      });
    });

    expect(
      await screen.findByRole('heading', { name: 'Project created successfully' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Scaffolded 18 files')).toBeInTheDocument();
    expect(screen.getByText('C:\\projects\\billing-web')).toBeInTheDocument();
    expect(useWorkspaceStore.getState().completedSteps).toContain('project');

    fireEvent.click(screen.getByRole('button', { name: 'Open folder' }));

    await waitFor(() => expect(harness.openFolder).toHaveBeenCalledWith('session-1'));
  });

  it('blocks creation while the name or a catalog option is invalid', async () => {
    const harness = createScaffoldHarness();
    window.agentForge = harness.api;

    renderPage();

    const nameInput = await screen.findByLabelText('Project name');
    const createButton = screen.getByRole('button', { name: 'Create project' });

    await chooseFolder();

    fireEvent.change(nameInput, { target: { value: '' } });
    expect(await screen.findByText('Project name is required.')).toBeInTheDocument();
    expect(createButton).toBeDisabled();

    fireEvent.change(nameInput, { target: { value: 'bad/name' } });
    expect(
      await screen.findByText('Use letters, numbers, dots, dashes, or underscores.'),
    ).toBeInTheDocument();
    expect(createButton).toBeDisabled();

    fireEvent.change(nameInput, { target: { value: 'billing-web' } });
    fireEvent.change(screen.getByLabelText('Template'), { target: { value: '' } });

    expect(await screen.findByText('Template is required.')).toBeInTheDocument();
    expect(createButton).toBeDisabled();
    expect(harness.start).not.toHaveBeenCalled();
  });
});
