/// <reference types="vite/client" />

import type { AgentForgeApi } from '@shared/types';

declare global {
  interface Window {
    agentForge?: AgentForgeApi;
  }
}

export {};
