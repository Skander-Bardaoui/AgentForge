import { describe, expect, it } from 'vitest';
import {
  expandWindowsVariables,
  mergePathValues,
  parseRegQueryValue,
  refreshWindowsPath,
} from './windows-env';

describe('parseRegQueryValue', () => {
  it('extracts an expanded string value', () => {
    const output = [
      '',
      'HKEY_CURRENT_USER\\Environment',
      '    Path    REG_EXPAND_SZ    %USERPROFILE%\\bin;C:\\Tools',
      '',
    ].join('\r\n');

    expect(parseRegQueryValue(output)).toBe('%USERPROFILE%\\bin;C:\\Tools');
  });

  it('extracts a plain string value', () => {
    const output = '    Path    REG_SZ    C:\\Tools;C:\\Other';
    expect(parseRegQueryValue(output)).toBe('C:\\Tools;C:\\Other');
  });

  it('ignores output without a Path value', () => {
    expect(parseRegQueryValue('ERROR: The system was unable to find the specified registry key.')).toBe(
      null,
    );
  });
});

describe('expandWindowsVariables', () => {
  it('expands percent variables case-insensitively', () => {
    expect(
      expandWindowsVariables('%localappdata%\\Microsoft\\WinGet\\Links;C:\\Windows', {
        LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local',
      }),
    ).toBe('C:\\Users\\me\\AppData\\Local\\Microsoft\\WinGet\\Links;C:\\Windows');
  });

  it('keeps unknown variables unchanged', () => {
    expect(expandWindowsVariables('%UNKNOWN%\\bin', {})).toBe('%UNKNOWN%\\bin');
  });
});

describe('mergePathValues', () => {
  it('deduplicates entries case-insensitively and keeps order', () => {
    expect(
      mergePathValues([
        'C:\\Windows;C:\\Tools',
        'c:\\tools;C:\\Python312\\Scripts',
        'C:\\Windows',
      ]),
    ).toBe('C:\\Windows;C:\\Tools;C:\\Python312\\Scripts');
  });

  it('drops empty entries and surrounding quotes', () => {
    expect(mergePathValues([';"C:\\Program Files\\nodejs";', null, undefined, ''])).toBe(
      'C:\\Program Files\\nodejs',
    );
  });
});

describe('refreshWindowsPath', () => {
  it('merges machine and user registry values into the existing PATH', async () => {
    const env: NodeJS.ProcessEnv = {
      USERPROFILE: 'C:\\Users\\me',
      PATH: 'C:\\Windows;C:\\Existing',
    };
    const queries: string[] = [];

    await refreshWindowsPath({
      env,
      platform: 'win32',
      force: true,
      runRegQuery: async (key) => {
        queries.push(key);

        if (key.startsWith('HKLM')) {
          return 'C:\\Windows;%SystemRoot%\\System32';
        }

        return '%USERPROFILE%\\bin';
      },
    });

    expect(queries).toHaveLength(2);
    expect(env.PATH).toBe(
      'C:\\Windows;%SystemRoot%\\System32;C:\\Users\\me\\bin;C:\\Existing',
    );
  });

  it('keeps the existing PATH when the registry cannot be read', async () => {
    const env: NodeJS.ProcessEnv = { PATH: 'C:\\Windows' };

    await refreshWindowsPath({
      env,
      platform: 'win32',
      force: true,
      runRegQuery: async () => null,
    });

    expect(env.PATH).toBe('C:\\Windows');
  });

  it('does nothing outside Windows', async () => {
    const env: NodeJS.ProcessEnv = { PATH: '/usr/local/bin' };
    let called = false;

    await refreshWindowsPath({
      env,
      platform: 'linux',
      runRegQuery: async () => {
        called = true;
        return null;
      },
    });

    expect(called).toBe(false);
    expect(env.PATH).toBe('/usr/local/bin');
  });
});
