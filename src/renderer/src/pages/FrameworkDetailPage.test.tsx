import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { FrameworkDetailPage } from './FrameworkDetailPage';
import { toFrameworkOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { TEST_MANIFESTS, createTestApi, makeCheckResult } from '@renderer/test/api-mock';

const reactManifest = TEST_MANIFESTS.find((framework) => framework.id === 'react');

if (!reactManifest) {
  throw new Error('React test manifest is required.');
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/environment']}>
      <FrameworkDetailPage />
    </MemoryRouter>,
  );
}

describe('FrameworkDetailPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.agentForge = createTestApi({
      checks: {
        react: makeCheckResult(reactManifest, {
          node: 'missing',
          npm: 'installed',
        }),
      },
    });
    useWorkspaceStore.setState({
      selectedFramework: toFrameworkOption(reactManifest),
      selectedAgent: null,
      settings: {
        themeSource: 'system',
        language: 'en',
      },
      completedSteps: ['framework'],
      searchOpen: false,
    });
  });

  it('renders requirement statuses, detected versions, and install actions', async () => {
    renderDetail();

    expect(
      await screen.findByRole('progressbar', { name: 'Requirements met' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Installed')).toBeInTheDocument();
    expect(screen.getByText('Missing')).toBeInTheDocument();
    expect(screen.getByText('Not detected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Install Node.js' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-check' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Install all missing' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Target version' })).toHaveValue('19');
  });
});
