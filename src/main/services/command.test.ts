import { describe, expect, it } from 'vitest';
import { resolveCommandTarget } from './command';

const WINDOWS_ENV: NodeJS.ProcessEnv = {
  PATH: 'C:\\Program Files\\nodejs;C:\\Users\\me\\AppData\\Roaming\\npm',
  PATHEXT: '.COM;.EXE;.BAT;.CMD',
  ComSpec: 'C:\\Windows\\System32\\cmd.exe',
};

function existingFiles(paths: readonly string[]): (path: string) => boolean {
  const files = new Set(paths.map((path) => path.toLowerCase()));
  return (path) => files.has(path.toLowerCase());
}

describe('resolveCommandTarget', () => {
  it('leaves commands unchanged outside Windows', () => {
    const target = resolveCommandTarget('npm', ['--version'], {
      platform: 'linux',
      env: { PATH: '/usr/local/bin', PATHEXT: '.CMD' },
    });

    expect(target).toEqual({
      executable: 'npm',
      args: ['--version'],
      windowsVerbatimArguments: false,
    });
  });

  it('resolves a Windows executable to its full path', () => {
    const target = resolveCommandTarget('node', ['--version'], {
      platform: 'win32',
      env: WINDOWS_ENV,
      isFile: existingFiles(['C:\\Program Files\\nodejs\\node.exe']),
    });

    expect(target).toEqual({
      executable: 'C:\\Program Files\\nodejs\\node.exe',
      args: ['--version'],
      windowsVerbatimArguments: false,
    });
  });

  it('runs a Windows batch shim through ComSpec with quoted arguments', () => {
    const target = resolveCommandTarget(
      'nest',
      ['--version', 'hello world', 'a&b', '(x86)', '100!'],
      {
        platform: 'win32',
        env: WINDOWS_ENV,
        isFile: existingFiles(['C:\\Users\\me\\AppData\\Roaming\\npm\\nest.cmd']),
      },
    );

    expect(target).toEqual({
      executable: 'C:\\Windows\\System32\\cmd.exe',
      args: [
        '/d',
        '/v:off',
        '/s',
        '/c',
        '""C:\\Users\\me\\AppData\\Roaming\\npm\\nest.cmd" "--version" "hello world" "a&b" "(x86)" "100!""',
      ],
      windowsVerbatimArguments: true,
    });
  });

  it('preserves PATHEXT precedence when several shims exist', () => {
    const target = resolveCommandTarget('npm', ['--version'], {
      platform: 'win32',
      env: { ...WINDOWS_ENV, PATHEXT: '.CMD;.EXE' },
      isFile: existingFiles([
        'C:\\Users\\me\\AppData\\Roaming\\npm\\npm.exe',
        'C:\\Users\\me\\AppData\\Roaming\\npm\\npm.cmd',
      ]),
    });

    expect(target.executable).toBe('C:\\Windows\\System32\\cmd.exe');
    expect(target.args.at(-1)).toBe(
      '""C:\\Users\\me\\AppData\\Roaming\\npm\\npm.cmd" "--version""',
    );
  });

  it('runs an exact extension request without appending another extension', () => {
    const target = resolveCommandTarget('node.exe', ['--version'], {
      platform: 'win32',
      env: WINDOWS_ENV,
      isFile: existingFiles(['C:\\Program Files\\nodejs\\node.exe']),
    });

    expect(target.executable).toBe('C:\\Program Files\\nodejs\\node.exe');
  });

  it('returns the bare command when no Windows executable is found', () => {
    const target = resolveCommandTarget('missing-tool', ['--version'], {
      platform: 'win32',
      env: WINDOWS_ENV,
      isFile: existingFiles([]),
    });

    expect(target).toEqual({
      executable: 'missing-tool',
      args: ['--version'],
      windowsVerbatimArguments: false,
    });
  });

  it('falls back to cmd.exe when ComSpec is not set', () => {
    const target = resolveCommandTarget('npm', ['--version'], {
      platform: 'win32',
      env: { ...WINDOWS_ENV, ComSpec: undefined },
      isFile: existingFiles(['C:\\Users\\me\\AppData\\Roaming\\npm\\npm.cmd']),
    });

    expect(target.executable).toBe('cmd.exe');
  });

  it('rejects percent signs in batch arguments', () => {
    expect(() =>
      resolveCommandTarget('npm', ['--message', '100%TEMP%'], {
        platform: 'win32',
        env: WINDOWS_ENV,
        isFile: existingFiles(['C:\\Users\\me\\AppData\\Roaming\\npm\\npm.cmd']),
      }),
    ).toThrow(/cannot be passed safely to a Windows batch command/);
  });

  it('rejects percent signs in a resolved batch path', () => {
    expect(() =>
      resolveCommandTarget('npm', ['--version'], {
        platform: 'win32',
        env: { ...WINDOWS_ENV, PATH: 'C:\\tools\\%TEMP%' },
        isFile: existingFiles(['C:\\tools\\%TEMP%\\npm.cmd']),
      }),
    ).toThrow(/The path for "npm"/);
  });

  it('strips quotes around PATH entries', () => {
    const target = resolveCommandTarget('npm', ['--version'], {
      platform: 'win32',
      env: { ...WINDOWS_ENV, PATH: '"C:\\Program Files\\nodejs"' },
      isFile: existingFiles(['C:\\Program Files\\nodejs\\npm.cmd']),
    });

    expect(target.args.at(-1)).toBe('""C:\\Program Files\\nodejs\\npm.cmd" "--version""');
  });

  describe('well-known install directories', () => {
    const PYTHON_ENV: NodeJS.ProcessEnv = {
      ...WINDOWS_ENV,
      PATH: 'C:\\Windows\\System32',
      LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local',
      APPDATA: 'C:\\Users\\me\\AppData\\Roaming',
      ProgramFiles: 'C:\\Program Files',
    };

    it('finds python installed after the app started', () => {
      const target = resolveCommandTarget('python', ['-m', 'pip'], {
        platform: 'win32',
        env: PYTHON_ENV,
        isFile: existingFiles([
          'C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\python.exe',
        ]),
        listDir: (path) =>
          path === 'C:\\Users\\me\\AppData\\Local\\Programs\\Python'
            ? ['Launcher', 'Python310', 'Python312']
            : [],
      });

      expect(target.executable).toBe(
        'C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\python.exe',
      );
    });

    it('prefers PATH matches over well-known directories', () => {
      const target = resolveCommandTarget('python', ['--version'], {
        platform: 'win32',
        env: { ...PYTHON_ENV, PATH: 'C:\\tools\\python' },
        isFile: existingFiles([
          'C:\\tools\\python\\python.exe',
          'C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\python.exe',
        ]),
        listDir: () => ['Python312'],
      });

      expect(target.executable).toBe('C:\\tools\\python\\python.exe');
    });

    it('finds pip-installed console scripts in the Python Scripts directory', () => {
      const target = resolveCommandTarget('django-admin', ['--version'], {
        platform: 'win32',
        env: PYTHON_ENV,
        isFile: existingFiles([
          'C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\Scripts\\django-admin.exe',
        ]),
        listDir: (path) =>
          path === 'C:\\Users\\me\\AppData\\Local\\Programs\\Python' ? ['Python312'] : [],
      });

      expect(target.executable).toBe(
        'C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\Scripts\\django-admin.exe',
      );
    });

    it('finds shims written to the WinGet Links directory', () => {
      const target = resolveCommandTarget('composer', ['--version'], {
        platform: 'win32',
        env: PYTHON_ENV,
        isFile: existingFiles([
          'C:\\Users\\me\\AppData\\Local\\Microsoft\\WinGet\\Links\\composer.bat',
        ]),
        listDir: () => [],
      });

      expect(target.executable).toBe('C:\\Windows\\System32\\cmd.exe');
      expect(target.args.at(-1)).toBe(
        '""C:\\Users\\me\\AppData\\Local\\Microsoft\\WinGet\\Links\\composer.bat" "--version""',
      );
    });

    it('does not scan well-known directories without a profile path', () => {
      const target = resolveCommandTarget('python', ['--version'], {
        platform: 'win32',
        env: { ...WINDOWS_ENV, PATH: 'C:\\Windows\\System32' },
        isFile: existingFiles([
          'C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\python.exe',
        ]),
        listDir: () => ['Python312'],
      });

      expect(target.executable).toBe('python');
    });
  });
});
