import { nativeTheme } from 'electron';
import { THEME_SOURCES } from '@shared/constants';
import type { ThemeSource, ThemeState } from '@shared/types';
import { getAppSettings } from './settings';

const themeSourceSet: ReadonlySet<string> = new Set(THEME_SOURCES);

export function isThemeSource(value: unknown): value is ThemeSource {
  return typeof value === 'string' && themeSourceSet.has(value);
}

export function getThemeState(): ThemeState {
  return {
    source: nativeTheme.themeSource,
    resolved: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
  };
}

export async function initializeTheme(): Promise<void> {
  try {
    const settings = await getAppSettings();
    nativeTheme.themeSource = settings.theme;
  } catch (error) {
    console.warn('Unable to restore the saved theme preference.', error);
    nativeTheme.themeSource = 'system';
  }
}

export function setThemeSource(source: ThemeSource): ThemeState {
  nativeTheme.themeSource = source;
  return getThemeState();
}
