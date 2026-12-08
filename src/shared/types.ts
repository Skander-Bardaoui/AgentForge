export type ThemeSource = 'system' | 'light' | 'dark';

export type ResolvedTheme = Exclude<ThemeSource, 'system'>;

export interface ThemeState {
  source: ThemeSource;
  resolved: ResolvedTheme;
}

export type FrameworkCategory = 'backend' | 'frontend' | 'fullstack';

export type SupportedPlatform = 'windows' | 'macos' | 'linux';

export type CheckStatus = 'installed' | 'missing' | 'outdated';

export interface CheckResult {
  requirementId: string;
  name: string;
  status: CheckStatus;
  detectedVersion: string | null;
  error: string | null;
}

export interface FrameworkCheckResult {
  frameworkId: string;
  platform: SupportedPlatform;
  results: CheckResult[];
}

export interface RequirementInstallCommands {
  windows: string;
  macos: string;
  linux: string;
}

export interface FrameworkRequirement {
  id: string;
  name: string;
  minVersion: string;
  checkCommand: string;
  checkCommands?: Partial<Record<SupportedPlatform, string>>;
  versionRegex: string;
  install: RequirementInstallCommands;
}

export interface ScaffoldVariable {
  name: string;
  description: string;
  default?: string;
  required?: boolean;
}

export interface FrameworkScaffold {
  command: string;
  variables: ScaffoldVariable[];
  createProjectDirectory?: boolean;
}

export interface FrameworkDocLink {
  title: string;
  url: string;
}

export interface FrameworkManifest {
  id: string;
  name: string;
  description: string;
  category: FrameworkCategory;
  language: string;
  logo: string;
  recommendedVersion: string;
  requirements: FrameworkRequirement[];
  scaffold: FrameworkScaffold;
  docs: FrameworkDocLink[];
}

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  versions: {
    electron: string;
    chrome: string;
    node: string;
  };
}

export interface ThemeApi {
  get(): Promise<ThemeState>;
  set(source: ThemeSource): Promise<ThemeState>;
  onChanged(listener: (state: ThemeState) => void): () => void;
}

export type AppLanguage = 'en' | 'es' | 'fr' | 'de' | 'ja';

export interface AppSettings {
  theme: ThemeSource;
  language: AppLanguage;
  defaultProjectsFolder: string | null;
  remoteCatalogUrl: string;
}

export type UpdateAppSettingsInput = Partial<AppSettings>;

export interface SettingsApi {
  get(): Promise<AppSettings>;
  update(patch: UpdateAppSettingsInput): Promise<AppSettings>;
}

export type CatalogUpdateStage =
  'downloading' | 'verifying' | 'validating' | 'installing' | 'completed' | 'failed';

export interface CatalogUpdateProgressEvent {
  stage: CatalogUpdateStage;
  message: string;
  percent: number | null;
  timestamp: string;
}

export interface CatalogUpdateStatus {
  source: 'bundled' | 'remote';
  lastUpdatedAt: string | null;
  frameworkCount: number | null;
  checksum: string | null;
  backupAvailable: boolean;
}

export interface CatalogApi {
  list(): Promise<FrameworkManifest[]>;
  get(id: string): Promise<FrameworkManifest | null>;
  checkFramework(frameworkId: string): Promise<FrameworkCheckResult>;
  update(): Promise<CatalogUpdateStatus>;
  getUpdateStatus(): Promise<CatalogUpdateStatus>;
  onUpdateProgress(listener: (event: CatalogUpdateProgressEvent) => void): () => void;
}

export interface EnvironmentApi {
  getPlatform(): Promise<SupportedPlatform>;
}

export type InstallDecision = 'confirm' | 'skip' | 'cancel';

export type InstallStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export type InstallSessionStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface InstallStep {
  id: string;
  requirementId: string;
  name: string;
  command: string;
  status: InstallStepStatus;
  exitCode: number | null;
  error: string | null;
  check: CheckResult | null;
}

export interface InstallSessionResult {
  sessionId: string;
  frameworkId: string;
  platform: SupportedPlatform;
  status: InstallSessionStatus;
  steps: InstallStep[];
  logPath: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface InstallConfirmationRequest {
  requestId: string;
  sessionId: string;
  frameworkId: string;
  stepId: string;
  requirementId: string;
  requirementName: string;
  command: string;
}

export interface InstallOutputEvent {
  sessionId: string;
  stepId: string;
  stream: 'stdout' | 'stderr';
  line: string;
  timestamp: string;
}

export interface InstallStepStatusEvent {
  sessionId: string;
  step: InstallStep;
}

export interface InstallCheckResultEvent {
  sessionId: string;
  stepId: string;
  check: CheckResult;
}

export interface InstallSessionStatusEvent {
  sessionId: string;
  status: InstallSessionStatus;
  finishedAt: string | null;
}

export interface InstallApi {
  start(frameworkId: string, requirementIds?: readonly string[]): Promise<InstallSessionResult>;
  respond(requestId: string, decision: InstallDecision): Promise<boolean>;
  cancel(sessionId: string): Promise<boolean>;
  retryStep(sessionId: string, stepId: string): Promise<InstallSessionResult>;
  onConfirm(listener: (request: InstallConfirmationRequest) => void): () => void;
  onOutput(listener: (event: InstallOutputEvent) => void): () => void;
  onStepStatus(listener: (event: InstallStepStatusEvent) => void): () => void;
  onCheckResult(listener: (event: InstallCheckResultEvent) => void): () => void;
  onSessionStatus(listener: (event: InstallSessionStatusEvent) => void): () => void;
}

export interface ScaffoldOptions {
  frameworkId: string;
  name: string;
  folder: string;
  groupId: string;
  options: Record<string, string>;
}

export interface ScaffoldPreview {
  command: string;
  projectPath: string | null;
}

export type ScaffoldSessionStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface ScaffoldSessionResult {
  sessionId: string;
  frameworkId: string;
  status: ScaffoldSessionStatus;
  name: string;
  folder: string;
  projectPath: string;
  outputPath: string;
  command: string;
  exitCode: number | null;
  error: string | null;
  logPath: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface ScaffoldOutputEvent {
  sessionId: string;
  stream: 'stdout' | 'stderr';
  line: string;
  timestamp: string;
}

export interface ScaffoldStatusEvent {
  sessionId: string;
  status: ScaffoldSessionStatus;
  exitCode: number | null;
  error: string | null;
  outputPath: string;
  finishedAt: string | null;
}

export interface ScaffoldApi {
  pickFolder(): Promise<string | null>;
  preview(options: ScaffoldOptions): Promise<ScaffoldPreview>;
  start(options: ScaffoldOptions): Promise<ScaffoldSessionResult>;
  cancel(sessionId: string): Promise<boolean>;
  openFolder(sessionId: string): Promise<boolean>;
  onOutput(listener: (event: ScaffoldOutputEvent) => void): () => void;
  onStatus(listener: (event: ScaffoldStatusEvent) => void): () => void;
}

export type SkillSource = 'catalog' | 'custom';

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  frameworkId: string;
  frameworkName: string;
  source: SkillSource;
  tags: string[];
  enabled: boolean;
}

export interface SkillDetail extends SkillSummary {
  content: string;
}

export interface CustomSkillInput {
  frameworkId: string;
  name: string;
  description: string;
  content: string;
}

export interface UpdateCustomSkillInput extends CustomSkillInput {
  id: string;
  originalFrameworkId: string;
}

export interface SkillsApi {
  list(frameworkId?: string): Promise<SkillSummary[]>;
  get(frameworkId: string, skillId: string): Promise<SkillDetail | null>;
  create(input: CustomSkillInput): Promise<SkillSummary>;
  update(input: UpdateCustomSkillInput): Promise<SkillSummary>;
  remove(frameworkId: string, skillId: string): Promise<boolean>;
  setEnabled(
    frameworkId: string,
    skillId: string,
    source: SkillSource,
    enabled: boolean,
  ): Promise<SkillSummary>;
}

export type AgentId = 'claude-code' | 'opencode' | 'qoder';

export type AgentFileKind = 'instructions' | 'skill' | 'rule';

export interface AgentSkillSummary {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface AgentFileSelection {
  skillIds: string[];
}

export interface AgentFile {
  path: string;
  content: string;
  kind: AgentFileKind;
}

export interface AgentFilesPreview {
  frameworkId: string;
  agentId: AgentId;
  files: AgentFile[];
}

export interface AgentFileConflict {
  path: string;
}

export type AgentFileConflictStrategy = 'error' | 'overwrite' | 'append';

export interface AgentFileWriteResult {
  path: string;
  status: 'created' | 'overwritten' | 'appended';
}

export interface AgentFilesApi {
  listSkills(frameworkId: string): Promise<AgentSkillSummary[]>;
  preview(
    frameworkId: string,
    agentId: AgentId,
    selection: AgentFileSelection,
  ): Promise<AgentFilesPreview>;
  inspect(projectPath: string, files: readonly AgentFile[]): Promise<AgentFileConflict[]>;
  generate(
    projectPath: string,
    files: readonly AgentFile[],
    strategy?: AgentFileConflictStrategy,
  ): Promise<AgentFileWriteResult[]>;
}

export interface AgentForgeApi {
  agentFiles: AgentFilesApi;
  getAppInfo(): Promise<AppInfo>;
  catalog: CatalogApi;
  environment: EnvironmentApi;
  install: InstallApi;
  scaffold: ScaffoldApi;
  settings: SettingsApi;
  skills: SkillsApi;
  theme: ThemeApi;
}
