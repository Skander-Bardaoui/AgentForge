import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import type {
  AgentFileConflict,
  AgentFileSelection,
  AgentFilesPreview,
  AgentFileWriteResult,
  AgentForgeApi,
  AgentSkillSummary,
  AppInfo,
  AppSettings,
  CatalogUpdateProgressEvent,
  CatalogUpdateStatus,
  FrameworkCheckResult,
  FrameworkManifest,
  InstallCheckResultEvent,
  InstallConfirmationRequest,
  InstallOutputEvent,
  InstallSessionResult,
  InstallSessionStatusEvent,
  InstallStepStatusEvent,
  ScaffoldOptions,
  ScaffoldOutputEvent,
  ScaffoldPreview,
  ScaffoldSessionResult,
  ScaffoldStatusEvent,
  SkillDetail,
  SkillSource,
  SkillSummary,
  SupportedPlatform,
  ThemeState,
  UpdateAppSettingsInput,
  UpdateCustomSkillInput,
} from '@shared/types';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, payload: T): void => {
    listener(payload);
  };

  ipcRenderer.on(channel, handler);

  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const api: AgentForgeApi = {
  agentFiles: {
    listSkills: (frameworkId) =>
      ipcRenderer.invoke(IPC_CHANNELS.agentFilesListSkills, frameworkId) as Promise<
        AgentSkillSummary[]
      >,
    preview: (frameworkId, agentId, selection: AgentFileSelection) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.agentFilesPreview,
        frameworkId,
        agentId,
        selection,
      ) as Promise<AgentFilesPreview>,
    inspect: (projectPath, files) =>
      ipcRenderer.invoke(IPC_CHANNELS.agentFilesInspect, projectPath, files) as Promise<
        AgentFileConflict[]
      >,
    generate: (projectPath, files, strategy) =>
      ipcRenderer.invoke(IPC_CHANNELS.agentFilesGenerate, projectPath, files, strategy) as Promise<
        AgentFileWriteResult[]
      >,
  },
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.appGetInfo) as Promise<AppInfo>,
  catalog: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.catalogList) as Promise<FrameworkManifest[]>,
    get: (id) =>
      ipcRenderer.invoke(IPC_CHANNELS.catalogGet, id) as Promise<FrameworkManifest | null>,
    checkFramework: (frameworkId) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.catalogCheckFramework,
        frameworkId,
      ) as Promise<FrameworkCheckResult>,
    update: () => ipcRenderer.invoke(IPC_CHANNELS.catalogUpdate) as Promise<CatalogUpdateStatus>,
    getUpdateStatus: () =>
      ipcRenderer.invoke(IPC_CHANNELS.catalogGetUpdateStatus) as Promise<CatalogUpdateStatus>,
    onUpdateProgress: (listener) =>
      subscribe<CatalogUpdateProgressEvent>(IPC_CHANNELS.catalogUpdateProgress, listener),
  },
  environment: {
    getPlatform: () =>
      ipcRenderer.invoke(IPC_CHANNELS.environmentGetPlatform) as Promise<SupportedPlatform>,
  },
  install: {
    start: (frameworkId, requirementIds) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.installStart,
        frameworkId,
        requirementIds,
      ) as Promise<InstallSessionResult>,
    respond: (requestId, decision) =>
      ipcRenderer.invoke(IPC_CHANNELS.installRespond, requestId, decision) as Promise<boolean>,
    cancel: (sessionId) =>
      ipcRenderer.invoke(IPC_CHANNELS.installCancel, sessionId) as Promise<boolean>,
    retryStep: (sessionId, stepId) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.installRetry,
        sessionId,
        stepId,
      ) as Promise<InstallSessionResult>,
    onConfirm: (listener) =>
      subscribe<InstallConfirmationRequest>(IPC_CHANNELS.installConfirm, listener),
    onOutput: (listener) => subscribe<InstallOutputEvent>(IPC_CHANNELS.installOutput, listener),
    onStepStatus: (listener) =>
      subscribe<InstallStepStatusEvent>(IPC_CHANNELS.installStepStatus, listener),
    onCheckResult: (listener) =>
      subscribe<InstallCheckResultEvent>(IPC_CHANNELS.installCheckResult, listener),
    onSessionStatus: (listener) =>
      subscribe<InstallSessionStatusEvent>(IPC_CHANNELS.installSessionStatus, listener),
  },
  scaffold: {
    pickFolder: () => ipcRenderer.invoke(IPC_CHANNELS.scaffoldPickFolder) as Promise<string | null>,
    preview: (options: ScaffoldOptions) =>
      ipcRenderer.invoke(IPC_CHANNELS.scaffoldPreview, options) as Promise<ScaffoldPreview>,
    start: (options: ScaffoldOptions) =>
      ipcRenderer.invoke(IPC_CHANNELS.scaffoldStart, options) as Promise<ScaffoldSessionResult>,
    cancel: (sessionId) =>
      ipcRenderer.invoke(IPC_CHANNELS.scaffoldCancel, sessionId) as Promise<boolean>,
    openFolder: (sessionId) =>
      ipcRenderer.invoke(IPC_CHANNELS.scaffoldOpenFolder, sessionId) as Promise<boolean>,
    onOutput: (listener) => subscribe<ScaffoldOutputEvent>(IPC_CHANNELS.scaffoldOutput, listener),
    onStatus: (listener) => subscribe<ScaffoldStatusEvent>(IPC_CHANNELS.scaffoldStatus, listener),
  },
  skills: {
    list: (frameworkId) =>
      ipcRenderer.invoke(IPC_CHANNELS.skillsList, frameworkId) as Promise<SkillSummary[]>,
    get: (frameworkId, skillId) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.skillsGet,
        frameworkId,
        skillId,
      ) as Promise<SkillDetail | null>,
    create: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.skillsCreate, input) as Promise<SkillSummary>,
    update: (input: UpdateCustomSkillInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.skillsUpdate, input) as Promise<SkillSummary>,
    remove: (frameworkId, skillId) =>
      ipcRenderer.invoke(IPC_CHANNELS.skillsRemove, frameworkId, skillId) as Promise<boolean>,
    setEnabled: (frameworkId, skillId, source: SkillSource, enabled) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.skillsSetEnabled,
        frameworkId,
        skillId,
        source,
        enabled,
      ) as Promise<SkillSummary>,
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.settingsGet) as Promise<AppSettings>,
    update: (patch: UpdateAppSettingsInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.settingsUpdate, patch) as Promise<AppSettings>,
  },
  theme: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.themeGet) as Promise<ThemeState>,
    set: (source) => ipcRenderer.invoke(IPC_CHANNELS.themeSet, source) as Promise<ThemeState>,
    onChanged: (listener) => {
      const handler = (_event: IpcRendererEvent, state: ThemeState): void => {
        listener(state);
      };

      ipcRenderer.on(IPC_CHANNELS.themeChanged, handler);

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.themeChanged, handler);
      };
    },
  },
};

if (!process.contextIsolated) {
  throw new Error('AgentForge requires Electron context isolation.');
}

contextBridge.exposeInMainWorld('agentForge', api);
