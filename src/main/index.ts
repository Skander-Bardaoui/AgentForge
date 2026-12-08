import { app, BrowserWindow, nativeTheme, session } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import { registerIpcHandlers } from './ipc';
import { getThemeState, initializeTheme } from './services/theme-service';
import { createMainWindow } from './window';

const isDevelopment = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;

function buildContentSecurityPolicy(): string {
  const scriptSource = isDevelopment ? "'self' 'unsafe-inline'" : "'self'";
  const connectSource = isDevelopment
    ? "'self' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*"
    : "'self'";

  return [
    "default-src 'self'",
    `script-src ${scriptSource}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    `connect-src ${connectSource}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}

function openMainWindow(): void {
  mainWindow = createMainWindow();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function broadcastThemeState(): void {
  const state = getThemeState();

  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.themeChanged, state);
    }
  }
}

async function bootstrap(): Promise<void> {
  await app.whenReady();

  if (process.platform === 'win32') {
    app.setAppUserModelId('com.agentforge.app');
  }

  await initializeTheme();

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [buildContentSecurityPolicy()],
      },
    });
  });

  registerIpcHandlers();
  nativeTheme.on('updated', broadcastThemeState);
  openMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      openMainWindow();
    }
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

void bootstrap();
