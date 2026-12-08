import type { AppLanguage, ThemeSource } from './types';

export const APP_NAME = 'AgentForge';

export const THEME_SOURCES = ['system', 'light', 'dark'] as const satisfies readonly ThemeSource[];

export const APP_LANGUAGES = [
  'en',
  'es',
  'fr',
  'de',
  'ja',
] as const satisfies readonly AppLanguage[];

export const DEFAULT_REMOTE_CATALOG_URL = 'https://github.com/agentforge-dev/catalog';

export const AGENT_SKILLS_FRAMEWORK_ID = 'agent';
export const AGENT_SKILLS_FRAMEWORK_NAME = 'All frameworks';

export const IPC_CHANNELS = {
  agentFilesGenerate: 'agent-files:generate',
  agentFilesInspect: 'agent-files:inspect',
  agentFilesListSkills: 'agent-files:list-skills',
  agentFilesPreview: 'agent-files:preview',
  appGetInfo: 'app:get-info',
  catalogCheckFramework: 'catalog:check-framework',
  catalogGet: 'catalog:get',
  catalogGetUpdateStatus: 'catalog:get-update-status',
  catalogList: 'catalog:list',
  catalogUpdate: 'catalog:update',
  catalogUpdateProgress: 'catalog:update-progress',
  environmentGetPlatform: 'environment:get-platform',
  installCancel: 'install:cancel',
  installCheckResult: 'install:check-result',
  installConfirm: 'install:confirm',
  installOutput: 'install:output',
  installRespond: 'install:respond',
  installRetry: 'install:retry',
  installSessionStatus: 'install:session-status',
  installStart: 'install:start',
  installStepStatus: 'install:step-status',
  scaffoldCancel: 'scaffold:cancel',
  scaffoldOpenFolder: 'scaffold:open-folder',
  scaffoldOutput: 'scaffold:output',
  scaffoldPickFolder: 'scaffold:pick-folder',
  scaffoldPreview: 'scaffold:preview',
  scaffoldStart: 'scaffold:start',
  scaffoldStatus: 'scaffold:status',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  skillsCreate: 'skills:create',
  skillsGet: 'skills:get',
  skillsList: 'skills:list',
  skillsRemove: 'skills:remove',
  skillsSetEnabled: 'skills:set-enabled',
  skillsUpdate: 'skills:update',
  themeGet: 'theme:get',
  themeSet: 'theme:set',
  themeChanged: 'theme:changed',
} as const;
