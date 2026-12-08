import { describe, expect, it, vi } from 'vitest';

const { app } = vi.hoisted(() => ({
  app: {
    getVersion: vi.fn(() => '0.1.0'),
  },
}));

vi.mock('electron', () => ({ app }));

import { getAppInfo } from './app-service';

describe('app service', () => {
  it('returns the AgentForge identity and runtime versions', () => {
    const info = getAppInfo();

    expect(info).toMatchObject({
      name: 'AgentForge',
      version: '0.1.0',
      platform: process.platform,
    });
    expect(info.versions.node).toBe(process.versions.node);
  });
});
