import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentForgeApi, ThemeSource, ThemeState } from '@shared/types';
import { THEME_STORAGE_KEY, useThemeStore } from './theme-store';

let themeListener: ((state: ThemeState) => void) | undefined;

const setThemeMock = vi.fn<(source: ThemeSource) => Promise<ThemeState>>();
const getThemeMock = vi.fn<() => Promise<ThemeState>>();
const onChangedMock = vi.fn<(listener: (state: ThemeState) => void) => () => void>();
const unsubscribeMock = vi.fn<() => void>();

function createBridge(): AgentForgeApi {
  return {
    agentFiles: {
      listSkills: vi.fn(async () => []),
      preview: vi.fn(async () => ({
        frameworkId: 'react',
        agentId: 'claude-code' as const,
        files: [],
      })),
      inspect: vi.fn(async () => []),
      generate: vi.fn(async () => []),
    },
    getAppInfo: vi.fn(async () => ({
      name: 'AgentForge',
      version: '0.1.0',
      platform: 'win32',
      versions: { electron: '45.6.1', chrome: '1', node: '22' },
    })),
    catalog: {
      list: vi.fn(async () => []),
      get: vi.fn(async () => null),
      checkFramework: vi.fn(async (frameworkId: string) => ({
        frameworkId,
        platform: 'windows' as const,
        results: [],
      })),
      update: vi.fn(async () => ({
        source: 'bundled' as const,
        lastUpdatedAt: null,
        frameworkCount: null,
        checksum: null,
        backupAvailable: false,
      })),
      getUpdateStatus: vi.fn(async () => ({
        source: 'bundled' as const,
        lastUpdatedAt: null,
        frameworkCount: null,
        checksum: null,
        backupAvailable: false,
      })),
      onUpdateProgress: vi.fn(() => () => undefined),
    },
    environment: {
      getPlatform: vi.fn(async () => 'windows' as const),
    },
    install: {
      start: vi.fn(async () => {
        throw new Error('Install is not used by the theme store tests.');
      }),
      respond: vi.fn(async () => true),
      cancel: vi.fn(async () => true),
      retryStep: vi.fn(async () => {
        throw new Error('Install is not used by the theme store tests.');
      }),
      onConfirm: vi.fn(() => () => undefined),
      onOutput: vi.fn(() => () => undefined),
      onStepStatus: vi.fn(() => () => undefined),
      onCheckResult: vi.fn(() => () => undefined),
      onSessionStatus: vi.fn(() => () => undefined),
    },
    scaffold: {
      pickFolder: vi.fn(async () => null),
      preview: vi.fn(async () => ({ command: '', projectPath: null })),
      start: vi.fn(async () => {
        throw new Error('Scaffold is not used by the theme store tests.');
      }),
      cancel: vi.fn(async () => true),
      openFolder: vi.fn(async () => false),
      onOutput: vi.fn(() => () => undefined),
      onStatus: vi.fn(() => () => undefined),
    },
    settings: {
      get: vi.fn(async () => ({
        theme: 'system' as const,
        language: 'en' as const,
        defaultProjectsFolder: null,
        remoteCatalogUrl: 'https://github.com/agentforge-dev/catalog',
      })),
      update: vi.fn(async (patch) => ({
        theme: 'system' as const,
        language: 'en' as const,
        defaultProjectsFolder: null,
        remoteCatalogUrl: 'https://github.com/agentforge-dev/catalog',
        ...patch,
      })),
    },
    skills: {
      list: vi.fn(async () => []),
      get: vi.fn(async () => null),
      create: vi.fn(async () => {
        throw new Error('Skills are not used by the theme store tests.');
      }),
      update: vi.fn(async () => {
        throw new Error('Skills are not used by the theme store tests.');
      }),
      remove: vi.fn(async () => false),
      setEnabled: vi.fn(async () => {
        throw new Error('Skills are not used by the theme store tests.');
      }),
    },
    theme: {
      get: getThemeMock,
      set: setThemeMock,
      onChanged: onChangedMock,
    },
  };
}

describe('useThemeStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    useThemeStore.setState({ source: 'system', resolved: 'light', initialized: false });
    themeListener = undefined;

    setThemeMock.mockImplementation(async (source) => ({
      source,
      resolved: source === 'system' ? 'light' : source,
    }));
    getThemeMock.mockResolvedValue({ source: 'system', resolved: 'light' });
    onChangedMock.mockImplementation((listener) => {
      themeListener = listener;
      return unsubscribeMock;
    });
    unsubscribeMock.mockImplementation(() => undefined);

    window.agentForge = createBridge();
  });

  it('initializes from the stored preference and applies the dark class', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    await useThemeStore.getState().initialize();

    expect(setThemeMock).toHaveBeenCalledWith('dark');
    expect(useThemeStore.getState()).toMatchObject({ source: 'dark', resolved: 'dark' });
    expect(document.documentElement).toHaveClass('dark');
  });

  it('applies theme updates broadcast by the main process', () => {
    const unsubscribe = useThemeStore.getState().subscribeToNativeTheme();

    themeListener?.({ source: 'dark', resolved: 'dark' });

    expect(useThemeStore.getState()).toMatchObject({ source: 'dark', resolved: 'dark' });
    expect(document.documentElement).toHaveClass('dark');

    unsubscribe();
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('resolves the system theme when the preload bridge is unavailable', async () => {
    window.agentForge = undefined;
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: true,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );

    await useThemeStore.getState().setSource('system');

    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    expect(useThemeStore.getState()).toMatchObject({ source: 'system', resolved: 'dark' });
    expect(document.documentElement).toHaveClass('dark');
  });
});
