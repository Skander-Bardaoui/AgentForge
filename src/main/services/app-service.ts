import { app } from 'electron';
import { APP_NAME } from '@shared/constants';
import type { AppInfo } from '@shared/types';

export function getAppInfo(): AppInfo {
  return {
    name: APP_NAME,
    version: app.getVersion(),
    platform: process.platform,
    versions: {
      electron: process.versions.electron ?? 'unknown',
      chrome: process.versions.chrome ?? 'unknown',
      node: process.versions.node ?? 'unknown',
    },
  };
}
