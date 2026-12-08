import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { CatalogUpdateProgressEvent } from '@shared/types';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { createTestApi } from '@renderer/test/api-mock';
import { SettingsPage } from './SettingsPage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  useWorkspaceStore.setState({
    selectedFramework: null,
    selectedAgent: null,
    settings: { themeSource: 'system', language: 'en' },
    completedSteps: [],
    searchOpen: false,
  });
});

describe('SettingsPage', () => {
  it('loads the saved catalog URL and synchronization status', async () => {
    window.agentForge = createTestApi({
      settings: {
        remoteCatalogUrl: 'https://github.com/acme/catalog',
        defaultProjectsFolder: '/projects',
      },
      catalogStatus: {
        source: 'remote',
        lastUpdatedAt: '2026-12-07T11:42:00.000Z',
        frameworkCount: 4,
        checksum: 'a'.repeat(64),
        backupAvailable: true,
      },
    });

    renderPage();

    expect(await screen.findByLabelText('Remote URL')).toHaveValue(
      'https://github.com/acme/catalog',
    );
    expect(screen.getByText('2026-12-07 11:42 UTC')).toBeInTheDocument();
    expect(
      screen.getByText('4 frameworks installed · Rollback backup available'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Synced').length).toBeGreaterThan(0);
  });

  it('saves the URL, updates the catalog, and reports progress', async () => {
    const progress: CatalogUpdateProgressEvent[] = [
      {
        stage: 'downloading',
        message: 'Downloading the remote catalog archive.',
        percent: 40,
        timestamp: '2026-12-07T11:42:00.000Z',
      },
      {
        stage: 'completed',
        message: 'Catalog updated with 4 frameworks.',
        percent: 100,
        timestamp: '2026-12-07T11:42:10.000Z',
      },
    ];
    const api = createTestApi({ catalogProgress: progress });
    const updateSettings = vi.spyOn(api.settings, 'update');
    const updateCatalog = vi.spyOn(api.catalog, 'update');
    window.agentForge = api;

    renderPage();

    const urlInput = await screen.findByLabelText('Remote URL');
    fireEvent.change(urlInput, { target: { value: 'https://github.com/acme/catalog' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update catalog' }));

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({
        remoteCatalogUrl: 'https://github.com/acme/catalog',
      }),
    );
    await waitFor(() => expect(updateCatalog).toHaveBeenCalledTimes(1));

    expect(await screen.findByText('Catalog updated with 4 frameworks.')).toBeInTheDocument();
    expect(screen.getByText('2026-12-07 11:42 UTC')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('shows the backend error when the catalog update fails', async () => {
    window.agentForge = createTestApi({
      catalogUpdateError: new Error(
        'Checksum verification failed. The downloaded catalog was not installed.',
      ),
    });

    renderPage();

    await screen.findByLabelText('Remote URL');
    fireEvent.click(screen.getByRole('button', { name: 'Update catalog' }));

    expect(
      await screen.findByText(
        'Checksum verification failed. The downloaded catalog was not installed.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('validates the repository URL before saving', async () => {
    const api = createTestApi();
    const updateSettings = vi.spyOn(api.settings, 'update');
    const updateCatalog = vi.spyOn(api.catalog, 'update');
    window.agentForge = api;

    renderPage();

    const urlInput = await screen.findByLabelText('Remote URL');
    fireEvent.change(urlInput, { target: { value: 'https://example.com/owner/repo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update catalog' }));

    expect(
      await screen.findByText(
        'Use an HTTPS GitHub repository URL such as https://github.com/owner/repo.',
      ),
    ).toBeInTheDocument();
    expect(updateSettings).not.toHaveBeenCalled();
    expect(updateCatalog).not.toHaveBeenCalled();
  });
});
