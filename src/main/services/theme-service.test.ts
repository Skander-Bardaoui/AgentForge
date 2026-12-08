import { beforeEach, describe, expect, it, vi } from 'vitest';

const { nativeTheme } = vi.hoisted(() => ({
  nativeTheme: {
    themeSource: 'system' as 'system' | 'light' | 'dark',
    shouldUseDarkColors: false,
  },
}));

vi.mock('electron', () => ({ nativeTheme }));

import { getThemeState, isThemeSource, setThemeSource } from './theme-service';

describe('theme service', () => {
  beforeEach(() => {
    nativeTheme.themeSource = 'system';
    nativeTheme.shouldUseDarkColors = false;
  });

  it('accepts only supported theme sources', () => {
    expect(isThemeSource('system')).toBe(true);
    expect(isThemeSource('light')).toBe(true);
    expect(isThemeSource('dark')).toBe(true);
    expect(isThemeSource('sepia')).toBe(false);
    expect(isThemeSource(undefined)).toBe(false);
  });

  it('reports the native source and resolved appearance', () => {
    nativeTheme.shouldUseDarkColors = true;

    expect(getThemeState()).toEqual({ source: 'system', resolved: 'dark' });
  });

  it('writes the source to nativeTheme and returns the resulting state', () => {
    nativeTheme.shouldUseDarkColors = true;

    expect(setThemeSource('dark')).toEqual({ source: 'dark', resolved: 'dark' });
    expect(nativeTheme.themeSource).toBe('dark');
  });
});
