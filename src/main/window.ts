import { app, BrowserWindow, nativeTheme } from 'electron';
import { join } from 'node:path';
import { APP_NAME } from '@shared/constants';

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    title: APP_NAME,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0B1120' : '#F8FAFC',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  window.once('ready-to-show', () => {
    window.show();
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  const rendererUrl = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined;

  if (rendererUrl) {
    window.loadURL(rendererUrl).catch((error: unknown) => {
      console.error('Failed to load the renderer development server.', error);
    });
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html')).catch((error: unknown) => {
      console.error('Failed to load the renderer entry point.', error);
    });
  }

  return window;
}
