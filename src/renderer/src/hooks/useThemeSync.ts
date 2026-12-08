import { useEffect, useRef } from 'react';
import { useThemeStore } from '@renderer/store/theme-store';
import { useWorkspaceStore } from '@renderer/store/workspace-store';

export function useThemeSync(): void {
  const themeSource = useWorkspaceStore((state) => state.settings.themeSource);
  const language = useWorkspaceStore((state) => state.settings.language);
  const setThemeSource = useWorkspaceStore((state) => state.setThemeSource);
  const setLanguage = useWorkspaceStore((state) => state.setLanguage);
  const setSource = useThemeStore((state) => state.setSource);
  const hydratedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const api = window.agentForge?.settings;

    if (!api) {
      hydratedRef.current = true;
      return;
    }

    void api
      .get()
      .then((settings) => {
        if (cancelled) {
          return;
        }

        setThemeSource(settings.theme);
        setLanguage(settings.language);
      })
      .catch((error: unknown) => {
        console.warn('Unable to load the saved settings.', error);
      })
      .finally(() => {
        if (!cancelled) {
          hydratedRef.current = true;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [setLanguage, setThemeSource]);

  useEffect(() => {
    void setSource(themeSource);
  }, [setSource, themeSource]);

  useEffect(() => useThemeStore.getState().subscribeToNativeTheme(), []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!hydratedRef.current) {
      return;
    }

    const api = window.agentForge?.settings;

    if (!api) {
      return;
    }

    void api.update({ theme: themeSource, language }).catch((error: unknown) => {
      console.warn('Unable to persist the appearance settings.', error);
    });
  }, [language, themeSource]);
}
