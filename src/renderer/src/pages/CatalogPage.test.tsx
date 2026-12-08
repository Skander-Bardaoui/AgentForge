import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { CatalogPage } from './CatalogPage';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { createTestApi } from '@renderer/test/api-mock';

function renderCatalog() {
  return render(
    <MemoryRouter initialEntries={['/framework']}>
      <CatalogPage />
    </MemoryRouter>,
  );
}

describe('CatalogPage filtering', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.agentForge = createTestApi();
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

  it('filters framework cards by category', async () => {
    renderCatalog();

    expect(await screen.findByRole('heading', { name: 'NestJS' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'React' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Frontend/ }));

    expect(screen.getByRole('heading', { name: 'React' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Angular' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'NestJS' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Spring Boot' })).not.toBeInTheDocument();
  });

  it('filters framework cards by search text', async () => {
    renderCatalog();

    await screen.findByRole('heading', { name: 'Spring Boot' });

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search frameworks' }), {
      target: { value: 'component-driven' },
    });

    expect(screen.getByRole('heading', { name: 'React' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Spring Boot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Angular' })).not.toBeInTheDocument();
  });

  it('combines category and search filters and resets them from the empty state', async () => {
    renderCatalog();

    await screen.findByRole('heading', { name: 'Spring Boot' });

    fireEvent.click(screen.getByRole('tab', { name: /Backend/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search frameworks' }), {
      target: { value: 'angular' },
    });

    expect(
      screen.getByRole('heading', { name: 'No frameworks match those filters' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));

    expect(screen.getByRole('heading', { name: 'NestJS' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'React' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search frameworks' })).toHaveValue('');
  });

  it('renders each framework brand logo', async () => {
    renderCatalog();

    const heading = await screen.findByRole('heading', { name: 'React' });
    const card = heading.closest('article');

    expect(card).not.toBeNull();
    const logo = card?.querySelector('img');
    expect(logo).toBeInstanceOf(HTMLImageElement);
    expect(logo).toHaveAttribute('src');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the catalog error state when the bridge rejects the list request', async () => {
    window.agentForge = createTestApi({ listError: new Error('Catalog unavailable.') });
    renderCatalog();

    expect(
      await screen.findByRole('heading', { name: 'Unable to load the framework catalog' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Catalog unavailable.')).toBeInTheDocument();
  });
});
