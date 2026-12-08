import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { SetupFooter } from './SetupFooter';
import { toFrameworkOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { TEST_MANIFESTS } from '@renderer/test/api-mock';

const reactManifest = TEST_MANIFESTS.find((manifest) => manifest.id === 'react');

if (!reactManifest) {
  throw new Error('React test manifest is required.');
}

function LocationProbe(): ReactElement {
  const location = useLocation();

  return <div>{`${location.pathname}${location.search}`}</div>;
}

function renderFooter(stepId: 'framework' | 'ai-agent') {
  return render(
    <MemoryRouter initialEntries={[`/${stepId}`]}>
      <Routes>
        <Route path="/framework" element={<SetupFooter currentStepId="framework" />} />
        <Route path="/environment" element={<LocationProbe />} />
        <Route path="/ai-agent" element={<SetupFooter currentStepId="ai-agent" />} />
        <Route path="/skills" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SetupFooter', () => {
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

  it('continues to the next step and records completion', () => {
    renderFooter('framework');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('/environment')).toBeInTheDocument();
    expect(useWorkspaceStore.getState().completedSteps).toContain('framework');
  });

  it('finishes the wizard into the skills library with a completion flag', () => {
    renderFooter('ai-agent');

    fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));

    expect(screen.getByText('/skills?setup=complete')).toBeInTheDocument();
    expect(useWorkspaceStore.getState().completedSteps).toContain('ai-agent');
  });
});
