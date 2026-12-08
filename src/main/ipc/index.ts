import { app, BrowserWindow, dialog, ipcMain, type OpenDialogOptions } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import type {
  AgentFile,
  AgentFileConflict,
  AgentFileConflictStrategy,
  AgentFileSelection,
  AgentFilesPreview,
  AgentFileWriteResult,
  AgentSkillSummary,
  CatalogUpdateStatus,
  FrameworkCheckResult,
  FrameworkManifest,
  InstallDecision,
  InstallSessionResult,
  ScaffoldOptions,
  ScaffoldPreview,
  ScaffoldSessionResult,
  SkillDetail,
  SkillSource,
  SkillSummary,
  SupportedPlatform,
  ThemeState,
} from '@shared/types';
import { getAppInfo } from '../services/app-service';
import {
  generateAgentFiles,
  inspectAgentFiles,
  isAgentId,
  listAgentSkills,
  previewAgentFiles,
} from '../services/agentFiles';
import { getFramework, isFrameworkId, listFrameworks } from '../services/catalog';
import { checkFramework, getPlatform } from '../services/environment';
import {
  cancelInstall,
  installMissing,
  respondToInstallConfirmation,
  retryInstallStep,
} from '../services/installer';
import {
  cancelScaffold,
  openScaffoldFolder,
  previewScaffold,
  startScaffold,
} from '../services/scaffold';
import {
  createCustomSkill,
  getManagedSkill,
  listManagedSkills,
  parseCustomSkillInput,
  parseUpdateCustomSkillInput,
  removeCustomSkill,
  setSkillEnabled,
  skillSourceSchema,
  updateCustomSkill,
} from '../services/skills';
import { getThemeState, isThemeSource, setThemeSource } from '../services/theme-service';
import { getCatalogUpdateStatus, updateRemoteCatalog } from '../services/remote-catalog';
import { getAppSettings, updateAppSettings } from '../services/settings';

const OPAQUE_ID_PATTERN = /^[A-Za-z0-9-]+$/;
const VARIABLE_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9]*$/;
const SKILL_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;
const MAX_SCAFFOLD_OPTIONS = 16;
const MAX_SCAFFOLD_OPTION_VALUE = 256;
const MAX_AGENT_FILES = 128;
const MAX_AGENT_FILE_PATH = 512;
const MAX_AGENT_FILE_CONTENT = 1_000_000;
const MAX_SELECTED_SKILLS = 64;
const AGENT_FILE_KINDS: readonly AgentFile['kind'][] = ['instructions', 'skill', 'rule'];
const CONFLICT_STRATEGIES: readonly AgentFileConflictStrategy[] = ['error', 'overwrite', 'append'];

function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && OPAQUE_ID_PATTERN.test(value);
}

function isAgentFileSelection(value: unknown): value is AgentFileSelection {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const skillIds = (value as Record<string, unknown>).skillIds;

  return (
    Array.isArray(skillIds) &&
    skillIds.length <= MAX_SELECTED_SKILLS &&
    skillIds.every((skillId) => typeof skillId === 'string' && SKILL_ID_PATTERN.test(skillId)) &&
    new Set(skillIds).size === skillIds.length
  );
}

function isAbsoluteFolderPath(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0')
  );
}

function isAgentFileList(value: unknown): value is AgentFile[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_AGENT_FILES) {
    return false;
  }

  const seen = new Set<string>();

  return value.every((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return false;
    }

    const candidate = entry as Record<string, unknown>;
    const path = candidate.path;
    const content = candidate.content;
    const kind = candidate.kind;

    if (
      typeof path !== 'string' ||
      path.length === 0 ||
      path.length > MAX_AGENT_FILE_PATH ||
      path.includes('\0') ||
      path.includes('\\') ||
      path.startsWith('/')
    ) {
      return false;
    }

    const segments = path.split('/');

    if (
      segments.some(
        (segment) => segment === '.' || segment === '..' || !FILE_SEGMENT_PATTERN.test(segment),
      )
    ) {
      return false;
    }

    if (
      typeof content !== 'string' ||
      content.length > MAX_AGENT_FILE_CONTENT ||
      content.includes('\0')
    ) {
      return false;
    }

    if (!AGENT_FILE_KINDS.includes(kind as AgentFile['kind'])) {
      return false;
    }

    if (seen.has(path)) {
      return false;
    }

    seen.add(path);
    return true;
  });
}

function isInstallDecision(value: unknown): value is InstallDecision {
  return value === 'confirm' || value === 'skip' || value === 'cancel';
}

function isRequirementIdList(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 32 &&
    value.every(isOpaqueId) &&
    new Set(value).size === value.length
  );
}

function isScaffoldOptions(value: unknown): value is ScaffoldOptions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const options = candidate.options;

  if (!isFrameworkId(candidate.frameworkId)) {
    return false;
  }

  if (
    typeof candidate.name !== 'string' ||
    candidate.name.length === 0 ||
    candidate.name.length > 64
  ) {
    return false;
  }

  if (
    typeof candidate.folder !== 'string' ||
    candidate.folder.length > 4096 ||
    candidate.folder.includes('\0')
  ) {
    return false;
  }

  if (
    typeof candidate.groupId !== 'string' ||
    candidate.groupId.length > 128 ||
    candidate.groupId.includes('\0')
  ) {
    return false;
  }

  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    return false;
  }

  const entries = Object.entries(options);

  return (
    entries.length <= MAX_SCAFFOLD_OPTIONS &&
    entries.every(
      ([key, optionValue]) =>
        VARIABLE_NAME_PATTERN.test(key) &&
        typeof optionValue === 'string' &&
        optionValue.length <= MAX_SCAFFOLD_OPTION_VALUE &&
        !optionValue.includes('\0'),
    )
  );
}

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.appGetInfo, () => getAppInfo());

  ipcMain.handle(IPC_CHANNELS.catalogList, (): Promise<FrameworkManifest[]> => listFrameworks());

  ipcMain.handle(
    IPC_CHANNELS.catalogGet,
    (_event, id: unknown): Promise<FrameworkManifest | null> => {
      if (!isFrameworkId(id)) {
        throw new TypeError('Invalid framework ID.');
      }

      return getFramework(id);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.catalogCheckFramework,
    (_event, id: unknown): Promise<FrameworkCheckResult> => {
      if (!isFrameworkId(id)) {
        throw new TypeError('Invalid framework ID.');
      }

      return checkFramework(id);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.agentFilesListSkills,
    (_event, frameworkId: unknown): Promise<AgentSkillSummary[]> => {
      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      return listAgentSkills(frameworkId);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.agentFilesPreview,
    (
      _event,
      frameworkId: unknown,
      agentId: unknown,
      selection: unknown,
    ): Promise<AgentFilesPreview> => {
      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      if (!isAgentId(agentId)) {
        throw new TypeError('Invalid agent ID.');
      }

      if (!isAgentFileSelection(selection)) {
        throw new TypeError('Invalid skill selection.');
      }

      return previewAgentFiles(frameworkId, agentId, selection);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.agentFilesInspect,
    (_event, projectPath: unknown, files: unknown): Promise<AgentFileConflict[]> => {
      if (!isAbsoluteFolderPath(projectPath)) {
        throw new TypeError('Invalid project path.');
      }

      if (!isAgentFileList(files)) {
        throw new TypeError('Invalid agent files.');
      }

      return inspectAgentFiles(projectPath, files);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.agentFilesGenerate,
    (
      _event,
      projectPath: unknown,
      files: unknown,
      strategy: unknown,
    ): Promise<AgentFileWriteResult[]> => {
      if (!isAbsoluteFolderPath(projectPath)) {
        throw new TypeError('Invalid project path.');
      }

      if (!isAgentFileList(files)) {
        throw new TypeError('Invalid agent files.');
      }

      if (
        strategy !== undefined &&
        !CONFLICT_STRATEGIES.includes(strategy as AgentFileConflictStrategy)
      ) {
        throw new TypeError('Invalid overwrite strategy.');
      }

      return generateAgentFiles(
        projectPath,
        files,
        strategy as AgentFileConflictStrategy | undefined,
      );
    },
  );

  ipcMain.handle(IPC_CHANNELS.environmentGetPlatform, (): SupportedPlatform => getPlatform());

  ipcMain.handle(
    IPC_CHANNELS.installStart,
    (_event, frameworkId: unknown, requirementIds: unknown): Promise<InstallSessionResult> => {
      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      if (requirementIds === undefined) {
        return installMissing(frameworkId);
      }

      if (!isRequirementIdList(requirementIds)) {
        throw new TypeError('Invalid requirement IDs.');
      }

      return installMissing(frameworkId, { requirementIds });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.installRespond,
    (_event, requestId: unknown, decision: unknown): boolean => {
      if (!isOpaqueId(requestId)) {
        throw new TypeError('Invalid install request ID.');
      }

      if (!isInstallDecision(decision)) {
        throw new TypeError('Invalid install decision.');
      }

      return respondToInstallConfirmation(requestId, decision);
    },
  );

  ipcMain.handle(IPC_CHANNELS.installCancel, (_event, sessionId: unknown): boolean => {
    if (!isOpaqueId(sessionId)) {
      throw new TypeError('Invalid install session ID.');
    }

    return cancelInstall(sessionId);
  });

  ipcMain.handle(
    IPC_CHANNELS.installRetry,
    (_event, sessionId: unknown, stepId: unknown): Promise<InstallSessionResult> => {
      if (!isOpaqueId(sessionId)) {
        throw new TypeError('Invalid install session ID.');
      }

      if (!isFrameworkId(stepId)) {
        throw new TypeError('Invalid install step ID.');
      }

      return retryInstallStep(sessionId, stepId);
    },
  );

  ipcMain.handle(IPC_CHANNELS.scaffoldPickFolder, async (event): Promise<string | null> => {
    const options: OpenDialogOptions = {
      title: 'Choose a project folder',
      buttonLabel: 'Select folder',
      defaultPath: app.getPath('home'),
      properties: ['openDirectory', 'createDirectory'],
    };
    const parent = BrowserWindow.fromWebContents(event.sender);
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);

    return result.canceled ? null : (result.filePaths[0] ?? null);
  });

  ipcMain.handle(
    IPC_CHANNELS.scaffoldPreview,
    (_event, input: unknown): Promise<ScaffoldPreview> => {
      if (!isScaffoldOptions(input)) {
        throw new TypeError('Invalid scaffold options.');
      }

      return previewScaffold(input);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.scaffoldStart,
    (_event, input: unknown): Promise<ScaffoldSessionResult> => {
      if (!isScaffoldOptions(input)) {
        throw new TypeError('Invalid scaffold options.');
      }

      return startScaffold(input);
    },
  );

  ipcMain.handle(IPC_CHANNELS.scaffoldCancel, (_event, sessionId: unknown): boolean => {
    if (!isOpaqueId(sessionId)) {
      throw new TypeError('Invalid scaffold session ID.');
    }

    return cancelScaffold(sessionId);
  });

  ipcMain.handle(
    IPC_CHANNELS.scaffoldOpenFolder,
    (_event, sessionId: unknown): Promise<boolean> => {
      if (!isOpaqueId(sessionId)) {
        throw new TypeError('Invalid scaffold session ID.');
      }

      return openScaffoldFolder(sessionId);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.skillsList,
    (_event, frameworkId: unknown): Promise<SkillSummary[]> => {
      if (frameworkId === undefined) {
        return listManagedSkills();
      }

      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      return listManagedSkills(frameworkId);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.skillsGet,
    (_event, frameworkId: unknown, skillId: unknown): Promise<SkillDetail | null> => {
      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      if (typeof skillId !== 'string' || !SKILL_ID_PATTERN.test(skillId)) {
        throw new TypeError('Invalid skill ID.');
      }

      return getManagedSkill(frameworkId, skillId);
    },
  );

  ipcMain.handle(IPC_CHANNELS.skillsCreate, (_event, input: unknown): Promise<SkillSummary> =>
    createCustomSkill(parseCustomSkillInput(input)),
  );

  ipcMain.handle(IPC_CHANNELS.skillsUpdate, (_event, input: unknown): Promise<SkillSummary> =>
    updateCustomSkill(parseUpdateCustomSkillInput(input)),
  );

  ipcMain.handle(
    IPC_CHANNELS.skillsRemove,
    (_event, frameworkId: unknown, skillId: unknown): Promise<boolean> => {
      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      if (typeof skillId !== 'string' || !SKILL_ID_PATTERN.test(skillId)) {
        throw new TypeError('Invalid skill ID.');
      }

      return removeCustomSkill(frameworkId, skillId);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.skillsSetEnabled,
    (
      _event,
      frameworkId: unknown,
      skillId: unknown,
      source: unknown,
      enabled: unknown,
    ): Promise<SkillSummary> => {
      if (!isFrameworkId(frameworkId)) {
        throw new TypeError('Invalid framework ID.');
      }

      if (typeof skillId !== 'string' || !SKILL_ID_PATTERN.test(skillId)) {
        throw new TypeError('Invalid skill ID.');
      }

      const parsedSource = skillSourceSchema.safeParse(source);

      if (!parsedSource.success) {
        throw new TypeError('Invalid skill source.');
      }

      if (typeof enabled !== 'boolean') {
        throw new TypeError('Invalid enabled state.');
      }

      return setSkillEnabled(frameworkId, skillId, parsedSource.data as SkillSource, enabled);
    },
  );

  ipcMain.handle(IPC_CHANNELS.settingsGet, () => getAppSettings());

  ipcMain.handle(IPC_CHANNELS.settingsUpdate, (_event, patch: unknown) => updateAppSettings(patch));

  ipcMain.handle(IPC_CHANNELS.catalogGetUpdateStatus, (): Promise<CatalogUpdateStatus> =>
    getCatalogUpdateStatus(),
  );

  ipcMain.handle(IPC_CHANNELS.catalogUpdate, (event): Promise<CatalogUpdateStatus> => {
    const sender = event.sender;

    return updateRemoteCatalog((progress) => {
      if (!sender.isDestroyed()) {
        sender.send(IPC_CHANNELS.catalogUpdateProgress, progress);
      }
    });
  });

  ipcMain.handle(IPC_CHANNELS.themeGet, (): ThemeState => getThemeState());

  ipcMain.handle(IPC_CHANNELS.themeSet, (_event, source: unknown): ThemeState => {
    if (!isThemeSource(source)) {
      throw new TypeError('Invalid theme source.');
    }

    return setThemeSource(source);
  });
}
