import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { useThemeStore } from './store/theme-store';
import { useWorkspaceStore } from './store/workspace-store';
import { createTestApi } from './test/api-mock';

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App shell', () => {
  beforeEach(() => {
    window.agentForge = createTestApi();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.lang = '';
    useThemeStore.setState({ source: 'system', resolved: 'light', initialized: false });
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
  });

  it('redirects the root route into the setup shell', async () => {
    renderApp();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Select a framework' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Setup progress' })).toHaveTextContent(
      'Framework',
    );
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('selects a framework and opens its detail page', async () => {
    renderApp();

    fireEvent.click(await screen.findByRole('button', { name: 'Select React' }));

    expect(useWorkspaceStore.getState().selectedFramework?.id).toBe('react');
    expect(useWorkspaceStore.getState().completedSteps).toContain('framework');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Verify your environment' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('progressbar', { name: 'Requirements met' }),
    ).toBeInTheDocument();
  });

  it('applies a theme selected from the preferences menu', async () => {
    renderApp('/settings');

    fireEvent.click(screen.getByRole('button', { name: 'Appearance and language' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Dark' }));

    expect(useWorkspaceStore.getState().settings.themeSource).toBe('dark');
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
  });

  it('opens search with Ctrl+K and selects a framework result', async () => {
    renderApp('/settings');

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    expect(await screen.findByRole('dialog', { name: 'Search AgentForge' })).toBeInTheDocument();

    const search = screen.getByRole('combobox', { name: 'Search' });

    fireEvent.change(search, { target: { value: 'React 19' } });
    fireEvent.keyDown(search, { key: 'Enter' });

    await waitFor(() => {
      expect(useWorkspaceStore.getState().selectedFramework?.id).toBe('react');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
