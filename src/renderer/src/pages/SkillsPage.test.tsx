import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AgentForgeApi,
  CustomSkillInput,
  SkillSummary,
  UpdateCustomSkillInput,
} from '@shared/types';
import { SkillsPage } from './SkillsPage';
import { toFrameworkOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { TEST_MANIFESTS, createTestApi } from '@renderer/test/api-mock';

const reactManifest = TEST_MANIFESTS.find((manifest) => manifest.id === 'react');

if (!reactManifest) {
  throw new Error('React test manifest is required.');
}

const catalogSkill: SkillSummary = {
  id: 'architecture',
  name: 'react-architecture',
  description: 'Structure React applications by feature.',
  frameworkId: 'react',
  frameworkName: 'React',
  source: 'catalog',
  tags: ['architecture'],
  enabled: true,
};

const customSkill: SkillSummary = {
  id: 'react-review',
  name: 'react-review',
  description: 'Review components for accessibility.',
  frameworkId: 'react',
  frameworkName: 'React',
  source: 'custom',
  tags: ['custom'],
  enabled: true,
};

const agentSkill: SkillSummary = {
  id: 'agent-planning',
  name: 'agent-planning',
  description: 'Plan work before editing code.',
  frameworkId: 'agent',
  frameworkName: 'All frameworks',
  source: 'catalog',
  tags: ['agent'],
  enabled: true,
};

interface SkillsHarness {
  api: AgentForgeApi;
  list: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  setEnabled: ReturnType<typeof vi.fn>;
}

function createSkillsHarness(): SkillsHarness {
  const base = createTestApi();
  const skills: SkillSummary[] = [agentSkill, catalogSkill, customSkill];

  const list = vi.fn(async (): Promise<SkillSummary[]> => skills.map((skill) => ({ ...skill })));

  const get = vi.fn(async (frameworkId: string, skillId: string) => {
    const found = skills.find((skill) => skill.frameworkId === frameworkId && skill.id === skillId);

    return found ? { ...found, tags: [...found.tags], content: '# Review checklist\n' } : null;
  });

  const create = vi.fn(async (input: CustomSkillInput): Promise<SkillSummary> => ({
    id: input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: input.name,
    description: input.description,
    frameworkId: input.frameworkId,
    frameworkName: 'React',
    source: 'custom',
    tags: ['custom'],
    enabled: true,
  }));

  const update = vi.fn(async (input: UpdateCustomSkillInput): Promise<SkillSummary> => ({
    id: input.id,
    name: input.name,
    description: input.description,
    frameworkId: input.frameworkId,
    frameworkName: 'React',
    source: 'custom',
    tags: ['custom'],
    enabled: true,
  }));

  const remove = vi.fn(async () => true);

  const setEnabled = vi.fn(
    async (
      frameworkId: string,
      skillId: string,
      source: SkillSummary['source'],
      enabled: boolean,
    ): Promise<SkillSummary> => {
      const found = skills.find(
        (skill) =>
          skill.frameworkId === frameworkId && skill.id === skillId && skill.source === source,
      );

      if (!found) {
        throw new Error(`Unknown skill "${skillId}".`);
      }

      return { ...found, enabled };
    },
  );

  const api: AgentForgeApi = {
    ...base,
    skills: {
      list,
      get,
      create,
      update,
      remove,
      setEnabled,
    },
  };

  return { api, list, get, create, update, remove, setEnabled };
}

function renderPage(initialEntries: string[] = ['/skills']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/skills" element={<SkillsPage />} />
        <Route path="/framework" element={<div>framework route</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SkillsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useWorkspaceStore.setState({
      selectedFramework: toFrameworkOption(reactManifest),
      selectedAgent: null,
      settings: {
        themeSource: 'system',
        language: 'en',
      },
      completedSteps: [],
      searchOpen: false,
    });
  });

  it('lists skills, filters by search and tag, and toggles enablement', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;

    renderPage();

    expect(await screen.findByText('react-architecture')).toBeInTheDocument();
    expect(screen.getByText('react-review')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: 'Enable react-architecture' }));

    await waitFor(() =>
      expect(harness.setEnabled).toHaveBeenCalledWith('react', 'architecture', 'catalog', false),
    );
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Enable react-architecture' })).not.toBeChecked(),
    );

    fireEvent.change(screen.getByLabelText('Search skills'), { target: { value: 'review' } });

    expect(screen.queryByText('react-architecture')).not.toBeInTheDocument();
    expect(screen.getByText('react-review')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search skills'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Filter by tag'), {
      target: { value: 'architecture' },
    });

    expect(screen.getByText('react-architecture')).toBeInTheDocument();
    expect(screen.queryByText('react-review')).not.toBeInTheDocument();
  });

  it('lists shared agent skills once with a global enable toggle', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;

    renderPage();

    expect(await screen.findByText('agent-planning')).toBeInTheDocument();
    expect(screen.getByText('All frameworks')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: 'Enable agent-planning' }));

    await waitFor(() =>
      expect(harness.setEnabled).toHaveBeenCalledWith(
        'agent',
        'agent-planning',
        'catalog',
        false,
      ),
    );
  });

  it('creates a custom skill from the drawer', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;

    renderPage();

    await screen.findByText('react-architecture');
    fireEvent.click(screen.getByRole('button', { name: 'Add custom skill' }));

    const drawer = await screen.findByRole('dialog');

    fireEvent.change(within(drawer).getByLabelText('Skill name'), {
      target: { value: 'Accessibility checklist' },
    });
    fireEvent.change(within(drawer).getByLabelText('Description'), {
      target: { value: 'Check components for keyboard and screen reader support.' },
    });
    fireEvent.change(within(drawer).getByLabelText('Framework'), {
      target: { value: 'react' },
    });
    fireEvent.change(within(drawer).getByLabelText('Skill instructions (Markdown)'), {
      target: { value: '# Checklist\n\n- Use semantic elements.' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save skill' }));

    await waitFor(() =>
      expect(harness.create).toHaveBeenCalledWith({
        frameworkId: 'react',
        name: 'Accessibility checklist',
        description: 'Check components for keyboard and screen reader support.',
        content: '# Checklist\n\n- Use semantic elements.',
      }),
    );
    expect(await screen.findByText('Accessibility checklist')).toBeInTheDocument();
  });

  it('edits only custom skills and keeps Markdown content', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;

    renderPage();

    await screen.findByText('react-review');
    fireEvent.click(screen.getByRole('button', { name: 'Edit react-review' }));

    const drawer = await screen.findByRole('dialog');

    await waitFor(() =>
      expect(within(drawer).getByLabelText('Skill name')).toHaveValue('react-review'),
    );
    expect(within(drawer).getByLabelText('Skill instructions (Markdown)')).toHaveValue(
      '# Review checklist\n',
    );

    fireEvent.change(within(drawer).getByLabelText('Skill name'), {
      target: { value: 'React review' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save skill' }));

    await waitFor(() =>
      expect(harness.update).toHaveBeenCalledWith({
        id: 'react-review',
        originalFrameworkId: 'react',
        frameworkId: 'react',
        name: 'React review',
        description: 'Review components for accessibility.',
        content: '# Review checklist',
      }),
    );
  });

  it('deletes custom skills after confirmation', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;

    renderPage();

    await screen.findByText('react-review');
    fireEvent.click(screen.getByRole('button', { name: 'Delete react-review' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete custom skill')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete skill' }));

    await waitFor(() => expect(harness.remove).toHaveBeenCalledWith('react', 'react-review'));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Edit react-review' })).not.toBeInTheDocument(),
    );
  });

  it('shows the setup completion summary and dismisses it', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;
    useWorkspaceStore.setState({
      completedSteps: ['framework', 'environment', 'installation', 'project', 'ai-agent'],
    });

    renderPage(['/skills?setup=complete']);

    expect(await screen.findByText('Setup complete')).toBeInTheDocument();
    expect(screen.getByText(/React 19 is configured for this workspace\./)).toBeInTheDocument();
    expect(screen.getByText('5 of 5 setup steps completed.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByText('Setup complete')).not.toBeInTheDocument());
  });

  it('starts another setup from the completion summary', async () => {
    const harness = createSkillsHarness();
    window.agentForge = harness.api;
    useWorkspaceStore.setState({
      completedSteps: ['framework', 'environment', 'installation', 'project', 'ai-agent'],
    });

    renderPage(['/skills?setup=complete']);

    await screen.findByText('react-architecture');
    fireEvent.click(screen.getByRole('button', { name: 'Start another setup' }));

    expect(await screen.findByText('framework route')).toBeInTheDocument();
    expect(useWorkspaceStore.getState().selectedFramework).toBeNull();
    expect(useWorkspaceStore.getState().completedSteps).toEqual([]);
  });
});
