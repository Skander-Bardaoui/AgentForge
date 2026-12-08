import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useThemeSync } from '@renderer/hooks/useThemeSync';
import { CommandPalette } from '@renderer/components/layout/CommandPalette';
import { SetupLayout } from '@renderer/components/layout/SetupLayout';
import { UtilityLayout } from '@renderer/components/layout/UtilityLayout';
import { AiAgentPage } from '@renderer/pages/AiAgentPage';
import { CatalogPage } from '@renderer/pages/CatalogPage';
import { FrameworkDetailPage } from '@renderer/pages/FrameworkDetailPage';
import { InstallationPage } from '@renderer/pages/InstallationPage';
import { ProjectPage } from '@renderer/pages/ProjectPage';
import { SettingsPage } from '@renderer/pages/SettingsPage';
import { SkillsPage } from '@renderer/pages/SkillsPage';

export function App(): ReactElement {
  useThemeSync();

  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to="/framework" replace />} />
        <Route
          path="/framework"
          element={
            <SetupLayout stepId="framework">
              <CatalogPage />
            </SetupLayout>
          }
        />
        <Route
          path="/environment"
          element={
            <SetupLayout stepId="environment">
              <FrameworkDetailPage />
            </SetupLayout>
          }
        />
        <Route
          path="/installation"
          element={
            <SetupLayout stepId="installation">
              <InstallationPage />
            </SetupLayout>
          }
        />
        <Route
          path="/project"
          element={
            <SetupLayout stepId="project">
              <ProjectPage />
            </SetupLayout>
          }
        />
        <Route
          path="/ai-agent"
          element={
            <SetupLayout stepId="ai-agent">
              <AiAgentPage />
            </SetupLayout>
          }
        />
        <Route
          path="/skills"
          element={
            <UtilityLayout>
              <SkillsPage />
            </UtilityLayout>
          }
        />
        <Route
          path="/settings"
          element={
            <UtilityLayout>
              <SettingsPage />
            </UtilityLayout>
          }
        />
        <Route path="*" element={<Navigate to="/framework" replace />} />
      </Routes>
      <CommandPalette />
    </>
  );
}
