import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ThemeSource } from '@shared/types';
import type {
  AgentOption,
  FrameworkOption,
  Language,
  SetupStepId,
} from '@renderer/lib/setup-steps';

export const WORKSPACE_STORAGE_KEY = 'agentforge:workspace';

export interface WorkspaceSettings {
  themeSource: ThemeSource;
  language: Language;
}

interface PersistedWorkspaceState {
  selectedFramework: FrameworkOption | null;
  selectedAgent: AgentOption | null;
  settings: WorkspaceSettings;
  completedSteps: SetupStepId[];
}

export interface WorkspaceState extends PersistedWorkspaceState {
  searchOpen: boolean;
  setSelectedFramework: (framework: FrameworkOption | null) => void;
  setSelectedAgent: (agent: AgentOption | null) => void;
  setThemeSource: (source: ThemeSource) => void;
  setLanguage: (language: Language) => void;
  completeStep: (step: SetupStepId) => void;
  resetWorkspace: () => void;
  setSearchOpen: (open: boolean) => void;
  toggleSearch: () => void;
}

const initialWorkspaceState: PersistedWorkspaceState = {
  selectedFramework: null,
  selectedAgent: null,
  settings: {
    themeSource: 'system',
    language: 'en',
  },
  completedSteps: [],
};

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      ...initialWorkspaceState,
      searchOpen: false,

      setSelectedFramework: (framework) => {
        set((state) => {
          if (state.selectedFramework?.id === framework?.id) {
            return {};
          }

          return {
            selectedFramework: framework,
            completedSteps: [],
          };
        });
      },

      setSelectedAgent: (agent) => {
        set({ selectedAgent: agent });
      },

      setThemeSource: (source) => {
        set((state) => ({
          settings: {
            ...state.settings,
            themeSource: source,
          },
        }));
      },

      setLanguage: (language) => {
        set((state) => ({
          settings: {
            ...state.settings,
            language,
          },
        }));
      },

      completeStep: (step) => {
        set((state) =>
          state.completedSteps.includes(step)
            ? {}
            : { completedSteps: [...state.completedSteps, step] },
        );
      },

      resetWorkspace: () => {
        set({ ...initialWorkspaceState, searchOpen: false });
      },

      setSearchOpen: (open) => {
        set({ searchOpen: open });
      },

      toggleSearch: () => {
        set((state) => ({ searchOpen: !state.searchOpen }));
      },
    }),
    {
      name: WORKSPACE_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      partialize: (state) => ({
        selectedFramework: state.selectedFramework,
        selectedAgent: state.selectedAgent,
        settings: state.settings,
        completedSteps: state.completedSteps,
      }),
    },
  ),
);
