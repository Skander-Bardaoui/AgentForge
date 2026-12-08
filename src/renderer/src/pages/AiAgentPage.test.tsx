import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AgentFile,
  AgentFileConflict,
  AgentFileConflictStrategy,
  AgentFileSelection,
  AgentFilesPreview,
  AgentFileWriteResult,
  AgentForgeApi,
  AgentId,
  AgentSkillSummary,
} from '@shared/types';
import { AGENT_PATHS, agentSkillPath } from '@shared/agent-paths';
import { AiAgentPage } from './AiAgentPage';
import { toFrameworkOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { TEST_MANIFESTS, createTestApi } from '@renderer/test/api-mock';

const reactManifest = TEST_MANIFESTS.find((manifest) => manifest.id === 'react');

if (!reactManifest) {
  throw new Error('React test manifest is required.');
}

const skills: readonly AgentSkillSummary[] = [
  {
    id: 'architecture',
    name: 'react-architecture',
    description: 'Structure React applications by feature.',
    enabled: true,
  },
  {
    id: 'testing',
    name: 'react-testing',
    description: 'Test behavior through user-visible roles.',
    enabled: false,
  },
];

interface AgentHarness {
  api: AgentForgeApi;
  listSkills: ReturnType<typeof vi.fn>;
  preview: ReturnType<typeof vi.fn>;
  inspect: ReturnType<typeof vi.fn>;
  generate: ReturnType<typeof vi.fn>;
  pickFolder: ReturnType<typeof vi.fn>;
}

function createAgentHarness(): AgentHarness {
  const base = createTestApi();

  const listSkills = vi.fn(async (frameworkId: string): Promise<AgentSkillSummary[]> => {
    if (frameworkId !== 'react') {
      throw new Error(`Unknown framework "${frameworkId}".`);
    }

    return [...skills];
  });

  const preview = vi.fn(
    async (
      frameworkId: string,
      agentId: AgentId,
      selection: AgentFileSelection,
    ): Promise<AgentFilesPreview> => {
      const skillFiles: AgentFile[] = selection.skillIds.map((skillId) => {
        const skill = skills.find((entry) => entry.id === skillId);

        if (!skill) {
          throw new Error(`Unknown skill "${skillId}".`);
        }

        return {
          path: agentSkillPath(agentId, skillId),
          kind: AGENT_PATHS[agentId].skillKind,
          content: `# ${skill.name}\n\n${skill.description}\n`,
        };
      });

      return {
        frameworkId,
        agentId,
        files: [
          {
            path: AGENT_PATHS[agentId].instructionsFile,
            kind: 'instructions',
            content: `# React context\n\nSkills: ${selection.skillIds.join(', ')}.\n`,
          },
          ...skillFiles,
        ],
      };
    },
  );

  const inspect = vi.fn(async (): Promise<AgentFileConflict[]> => []);
  const generate = vi.fn(
    async (
      _projectPath: string,
      files: readonly AgentFile[],
      strategy: AgentFileConflictStrategy = 'error',
    ): Promise<AgentFileWriteResult[]> =>
      files.map((file) => ({
        path: file.path,
        status:
          strategy === 'append'
            ? ('appended' as const)
            : strategy === 'overwrite'
              ? ('overwritten' as const)
              : ('created' as const),
      })),
  );
  const pickFolder = vi.fn(async () => 'C:\\projects');

  const api: AgentForgeApi = {
    ...base,
    scaffold: {
      ...base.scaffold,
      pickFolder,
    },
    agentFiles: {
      ...base.agentFiles,
      listSkills,
      preview,
      inspect,
      generate,
    },
  };

  return { api, listSkills, preview, inspect, generate, pickFolder };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/ai-agent']}>
      <AiAgentPage />
    </MemoryRouter>,
  );
}

async function chooseFolder(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
  await waitFor(() => expect(screen.getByLabelText('Project folder')).toHaveValue('C:\\projects'));
}

describe('AiAgentPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useWorkspaceStore.setState({
      selectedFramework: toFrameworkOption(reactManifest),
      selectedAgent: null,
      settings: {
        themeSource: 'system',
        language: 'en',
      },
      completedSteps: ['framework', 'environment', 'installation', 'project'],
      searchOpen: false,
    });
  });

  it('shows agent tiles, skills, and agent-specific file paths', async () => {
    const harness = createAgentHarness();
    window.agentForge = harness.api;

    renderPage();

    const claudeTile = await screen.findByRole('button', { name: 'Select Claude Code' });

    expect(claudeTile).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByLabelText('Include CLAUDE.md')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Include .claude/skills/architecture/SKILL.md'),
    ).toBeInTheDocument();
    expect(harness.listSkills).toHaveBeenCalledWith('react');

    fireEvent.click(screen.getByRole('button', { name: 'Select OpenCode' }));

    expect(await screen.findByLabelText('Include AGENTS.md')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Include .opencode/skills/architecture/SKILL.md'),
    ).toBeInTheDocument();

    await waitFor(() =>
      expect(harness.preview).toHaveBeenLastCalledWith('react', 'opencode', {
        skillIds: ['architecture'],
      }),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'react-testing' }));

    await waitFor(() =>
      expect(harness.preview).toHaveBeenLastCalledWith('react', 'opencode', {
        skillIds: ['architecture', 'testing'],
      }),
    );
  });

  it('keeps edits, previews Markdown, and generates into the chosen folder', async () => {
    const harness = createAgentHarness();
    window.agentForge = harness.api;

    renderPage();

    await screen.findByLabelText('Include CLAUDE.md');
    fireEvent.click(screen.getByRole('tab', { name: 'Edit' }));

    const editor = screen.getByLabelText('Edit CLAUDE.md');
    fireEvent.change(editor, { target: { value: '# Edited context\n\nCustom guidance.\n' } });

    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));

    expect(screen.getByRole('heading', { name: 'Edited context' })).toBeInTheDocument();

    await chooseFolder();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Generate into project' })).toBeEnabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Generate into project' }));

    await waitFor(() => expect(harness.generate).toHaveBeenCalledTimes(1));
    expect(harness.inspect).toHaveBeenCalledWith(
      'C:\\projects',
      expect.arrayContaining([
        expect.objectContaining({
          path: 'CLAUDE.md',
          content: '# Edited context\n\nCustom guidance.\n',
        }),
      ]),
    );
    expect(harness.generate).toHaveBeenCalledWith(
      'C:\\projects',
      expect.arrayContaining([expect.objectContaining({ path: 'CLAUDE.md' })]),
    );

    expect((await screen.findAllByText('Agent files generated')).length).toBeGreaterThan(0);
    expect(useWorkspaceStore.getState().completedSteps).toContain('ai-agent');
  });

  it('asks for confirmation and appends when files already exist', async () => {
    const harness = createAgentHarness();
    harness.inspect.mockResolvedValue([{ path: 'CLAUDE.md' }]);
    window.agentForge = harness.api;

    renderPage();

    await screen.findByLabelText('Include CLAUDE.md');
    await chooseFolder();

    fireEvent.click(screen.getByRole('button', { name: 'Generate into project' }));

    expect(await screen.findByText('Existing files found')).toBeInTheDocument();
    expect(harness.generate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('radio', { name: /Append to existing files/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Write files' }));

    await waitFor(() =>
      expect(harness.generate).toHaveBeenCalledWith('C:\\projects', expect.any(Array), 'append'),
    );
    expect((await screen.findAllByText('Agent files generated')).length).toBeGreaterThan(0);
  });
});
