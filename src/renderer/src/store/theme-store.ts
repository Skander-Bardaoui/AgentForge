import { create } from 'zustand';
import type { AgentForgeApi, ResolvedTheme, ThemeSource, ThemeState } from '@shared/types';

export const THEME_STORAGE_KEY = 'agentforge:theme-source';

interface ThemeStore {
  source: ThemeSource;
  resolved: ResolvedTheme;
  initialized: boolean;
  initialize: () => Promise<void>;
  setSource: (source: ThemeSource) => Promise<void>;
  subscribeToNativeTheme: () => () => void;
}

function isThemeSource(value: string | null): value is ThemeSource {
  return value === 'system' || value === 'light' || value === 'dark';
}

function getThemeApi(): AgentForgeApi['theme'] | undefined {
  return window.agentForge?.theme;
}

function readStoredSource(): ThemeSource {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeSource(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

function persistSource(source: ThemeSource): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, source);
  } catch {
    // A blocked storage backend should not prevent the theme from applying.
  }
}

function resolveTheme(source: ThemeSource): ResolvedTheme {
  if (source !== 'system') {
    return source;
  }

  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  return prefersDark ? 'dark' : 'light';
}

function applyTheme(resolved: ResolvedTheme): void {
  document.documentElement.classList.toggle('dark', resolved === 'dark');
}

export const useThemeStore = create<ThemeStore>()((set, get) => ({
  source: 'system',
  resolved: 'light',
  initialized: false,

  initialize: async () => {
    if (get().initialized) {
      return;
    }

    set({ initialized: true });
    await get().setSource(readStoredSource());
  },

  setSource: async (source) => {
    persistSource(source);

    const optimistic = resolveTheme(source);
    set({ source, resolved: optimistic });
    applyTheme(optimistic);

    const api = getThemeApi();
    if (!api) {
      return;
    }

    try {
      const confirmed: ThemeState = await api.set(source);

      if (get().source !== source) {
        return;
      }

      set({ source: confirmed.source, resolved: confirmed.resolved });
      applyTheme(confirmed.resolved);
    } catch (error) {
      console.warn('Theme synchronization with the main process failed.', error);
    }
  },

  subscribeToNativeTheme: () => {
    const api = getThemeApi();
    if (!api) {
      return () => undefined;
    }

    return api.onChanged((state) => {
      set({ source: state.source, resolved: state.resolved });
      applyTheme(state.resolved);
    });
  },
}));
