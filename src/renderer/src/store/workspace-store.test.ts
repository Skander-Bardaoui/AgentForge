import { beforeEach, describe, expect, it } from 'vitest';
import { AGENTS, FRAMEWORKS } from '@renderer/lib/setup-steps';
import { WORKSPACE_STORAGE_KEY, useWorkspaceStore } from './workspace-store';

const springBoot = FRAMEWORKS[0];
const react = FRAMEWORKS[2];
const claudeCode = AGENTS[0];

function resetStore(): void {
  useWorkspaceStore.setState({
    selectedFramework: null,
    selectedAgent: null,
    settings: {
      themeSource: 'system',
      language: 'en',
    },
    completedSteps: [],
    searchOpen: false,
  });
}

describe('useWorkspaceStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStore();
  });

  it('requires framework and agent options to be available', () => {
    expect(springBoot).toBeDefined();
    expect(react).toBeDefined();
    expect(claudeCode).toBeDefined();
  });

  it('stores the selected framework and resets setup progress when it changes', () => {
    const store = useWorkspaceStore.getState();

    store.setSelectedFramework(springBoot ?? null);
    store.completeStep('framework');
    store.completeStep('environment');

    expect(useWorkspaceStore.getState().selectedFramework?.id).toBe('spring-boot');
    expect(useWorkspaceStore.getState().completedSteps).toEqual(['framework', 'environment']);

    useWorkspaceStore.getState().setSelectedFramework(react ?? null);

    expect(useWorkspaceStore.getState().selectedFramework?.id).toBe('react');
    expect(useWorkspaceStore.getState().completedSteps).toEqual([]);
  });

  it('keeps progress when the same framework is selected again', () => {
    useWorkspaceStore.getState().setSelectedFramework(react ?? null);
    useWorkspaceStore.getState().completeStep('framework');

    useWorkspaceStore.getState().setSelectedFramework(react ?? null);

    expect(useWorkspaceStore.getState().completedSteps).toEqual(['framework']);
  });

  it('records each completed step once and stores the selected agent', () => {
    useWorkspaceStore.getState().completeStep('framework');
    useWorkspaceStore.getState().completeStep('framework');
    useWorkspaceStore.getState().setSelectedAgent(claudeCode ?? null);

    expect(useWorkspaceStore.getState().completedSteps).toEqual(['framework']);
    expect(useWorkspaceStore.getState().selectedAgent?.id).toBe('claude-code');
  });

  it('persists theme and language settings', () => {
    useWorkspaceStore.getState().setThemeSource('dark');
    useWorkspaceStore.getState().setLanguage('fr');

    const persisted = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);

    expect(persisted).toContain('"themeSource":"dark"');
    expect(persisted).toContain('"language":"fr"');
  });

  it('resets the workspace without dropping store actions', () => {
    useWorkspaceStore.getState().setSelectedFramework(springBoot ?? null);
    useWorkspaceStore.getState().setSelectedAgent(claudeCode ?? null);
    useWorkspaceStore.getState().completeStep('framework');
    useWorkspaceStore.getState().setThemeSource('dark');
    useWorkspaceStore.getState().setSearchOpen(true);

    useWorkspaceStore.getState().resetWorkspace();

    expect(useWorkspaceStore.getState()).toMatchObject({
      selectedFramework: null,
      selectedAgent: null,
      completedSteps: [],
      searchOpen: false,
      settings: {
        themeSource: 'system',
        language: 'en',
      },
    });
    expect(typeof useWorkspaceStore.getState().setSelectedFramework).toBe('function');
  });
});
