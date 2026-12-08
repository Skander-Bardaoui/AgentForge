import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  Cpu,
  FileCheck2,
  FileText,
  Folder,
  type LucideIcon,
} from 'lucide-react';
import type {
  AgentFile,
  AgentFileConflict,
  AgentFileConflictStrategy,
  AgentFileWriteResult,
  AgentId,
  AgentSkillSummary,
} from '@shared/types';
import { AGENT_PATHS } from '@shared/agent-paths';
import { AGENTS, getSetupStep, type AgentOption } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { cn } from '@renderer/lib/cn';
import {
  Badge,
  Button,
  Card,
  CardTitle,
  Checkbox,
  EmptyState,
  Input,
  MarkdownPreview,
  Modal,
  Skeleton,
  Tabs,
  Toast,
  type TabItem,
  type ToastTone,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/layout/PageHeader';
import { FrameworkRequired } from '@renderer/components/layout/FrameworkRequired';

type EditorTab = 'preview' | 'edit';

interface Notice {
  tone: ToastTone;
  title: string;
  description?: string;
}

interface SkillListState {
  frameworkId: string;
  skills: AgentSkillSummary[];
}

interface SkillListError {
  frameworkId: string;
  error: string;
}

interface FilePreviewState {
  key: string;
  files: AgentFile[];
}

interface FilePreviewError {
  key: string;
  error: string;
}

const DEFAULT_AGENT_ID: AgentId = 'claude-code';
const EDITOR_TABS: readonly TabItem<EditorTab>[] = [
  { value: 'preview', label: 'Preview' },
  { value: 'edit', label: 'Edit' },
];
const AGENT_ICONS: Record<AgentId, LucideIcon> = {
  'claude-code': Bot,
  opencode: Cpu,
  qoder: Code2,
};
const ABSOLUTE_PATH_PATTERN = /^(?:[A-Za-z]:[\\/]|\\\\|\/)/;

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

function formatSize(content: string): string {
  const bytes = new TextEncoder().encode(content).length;

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  return `${(bytes / 1024).toFixed(1)} KB`;
}

function resolveAgentId(agent: AgentOption | null): AgentId {
  if (agent && AGENTS.some((option) => option.id === agent.id)) {
    return agent.id as AgentId;
  }

  return DEFAULT_AGENT_ID;
}

export function AiAgentPage() {
  const step = getSetupStep('ai-agent');
  const api = window.agentForge ?? null;
  const agentFilesApi = api?.agentFiles ?? null;
  const scaffoldApi = api?.scaffold ?? null;
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const selectedAgent = useWorkspaceStore((state) => state.selectedAgent);
  const setSelectedAgent = useWorkspaceStore((state) => state.setSelectedAgent);
  const completeStep = useWorkspaceStore((state) => state.completeStep);
  const frameworkId = selectedFramework?.id ?? null;
  const agentId = resolveAgentId(selectedAgent);

  const [skillList, setSkillList] = useState<SkillListState | null>(null);
  const [skillListError, setSkillListError] = useState<SkillListError | null>(null);
  const [skillVersion, setSkillVersion] = useState(0);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [previewState, setPreviewState] = useState<FilePreviewState | null>(null);
  const [previewError, setPreviewError] = useState<FilePreviewError | null>(null);
  const [includedFiles, setIncludedFiles] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [activePath, setActivePath] = useState<string | null>(null);
  const [tab, setTab] = useState<EditorTab>('preview');
  const [projectPath, setProjectPath] = useState('');
  const [picking, setPicking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [conflicts, setConflicts] = useState<AgentFileConflict[] | null>(null);
  const [strategy, setStrategy] =
    useState<Exclude<AgentFileConflictStrategy, 'error'>>('overwrite');
  const [results, setResults] = useState<AgentFileWriteResult[] | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const skills = skillList?.frameworkId === frameworkId ? skillList.skills : null;
  const skillsError = skillListError?.frameworkId === frameworkId ? skillListError.error : null;
  const skillsLoading = Boolean(frameworkId) && Boolean(agentFilesApi) && !skills && !skillsError;
  const selectionKey = `${frameworkId ?? ''}\u0000${agentId}\u0000${[...selectedSkillIds]
    .sort()
    .join(',')}`;
  const files = previewState?.key === selectionKey ? previewState.files : null;
  const filesError = previewError?.key === selectionKey ? previewError.error : null;
  const filesLoading = Boolean(skills) && !files && !filesError;
  const trimmedProjectPath = projectPath.trim();
  const folderError =
    trimmedProjectPath.length > 0 && !ABSOLUTE_PATH_PATTERN.test(trimmedProjectPath)
      ? 'Use an absolute folder path.'
      : null;

  const editKey = (file: AgentFile): string => `${agentId}:${file.path}`;
  const isIncluded = (file: AgentFile): boolean => includedFiles[editKey(file)] !== false;
  const selectedFiles = files?.filter(isIncluded) ?? [];
  const activeFile =
    files?.find((file) => file.path === activePath && isIncluded(file)) ?? selectedFiles[0] ?? null;
  const activeContent = activeFile ? (edits[editKey(activeFile)] ?? activeFile.content) : '';
  const canGenerate =
    Boolean(agentFilesApi) &&
    selectedFiles.length > 0 &&
    trimmedProjectPath.length > 0 &&
    folderError === null &&
    !generating &&
    !filesLoading;

  useEffect(() => {
    if (!agentFilesApi || !frameworkId) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const next = await agentFilesApi.listSkills(frameworkId);

        if (cancelled) {
          return;
        }

        setSkillList({ frameworkId, skills: next });
        setSkillListError(null);
        setSelectedSkillIds(next.filter((skill) => skill.enabled).map((skill) => skill.id));

        const stored = useWorkspaceStore.getState().selectedAgent;

        if (!stored || !AGENTS.some((option) => option.id === stored.id)) {
          setSelectedAgent(AGENTS[0] ?? null);
        }
      } catch (error) {
        if (!cancelled) {
          setSkillListError({ frameworkId, error: errorMessage(error) });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [agentFilesApi, frameworkId, setSelectedAgent, skillVersion]);

  useEffect(() => {
    if (!agentFilesApi || !frameworkId || !skills) {
      return;
    }

    let cancelled = false;
    const key = selectionKey;

    void (async () => {
      try {
        const next = await agentFilesApi.preview(frameworkId, agentId, {
          skillIds: selectedSkillIds,
        });

        if (!cancelled) {
          setPreviewState({ key, files: next.files });
          setPreviewError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setPreviewError({ key, error: errorMessage(error) });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [agentFilesApi, agentId, frameworkId, selectedSkillIds, selectionKey, skills]);

  const retrySkills = (): void => {
    setSkillList(null);
    setSkillListError(null);
    setSkillVersion((version) => version + 1);
  };

  const chooseAgent = (agent: AgentOption): void => {
    setSelectedAgent(agent);
    setResults(null);
  };

  const toggleSkill = (skillId: string): void => {
    setSelectedSkillIds((current) =>
      current.includes(skillId) ? current.filter((id) => id !== skillId) : [...current, skillId],
    );
  };

  const toggleFile = (file: AgentFile): void => {
    const key = editKey(file);
    setIncludedFiles((current) => ({ ...current, [key]: current[key] === false }));
  };

  const editFile = (file: AgentFile, content: string): void => {
    setEdits((current) => ({ ...current, [editKey(file)]: content }));
    setResults(null);
  };

  const chooseFolder = (): void => {
    if (!scaffoldApi || picking) {
      return;
    }

    setPicking(true);

    void (async () => {
      try {
        const selected = await scaffoldApi.pickFolder();

        if (selected) {
          setProjectPath(selected);
          setNotice(null);
        }
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to choose a folder',
          description: errorMessage(error),
        });
      } finally {
        setPicking(false);
      }
    })();
  };

  const collectFiles = (): AgentFile[] =>
    selectedFiles.map((file) => ({
      ...file,
      content: edits[editKey(file)] ?? file.content,
    }));

  const generate = (): void => {
    if (!agentFilesApi || !canGenerate) {
      return;
    }

    setGenerating(true);
    setResults(null);
    setNotice(null);

    void (async () => {
      try {
        const payload = collectFiles();
        const found = await agentFilesApi.inspect(trimmedProjectPath, payload);

        if (found.length > 0) {
          setConflicts(found);
          return;
        }

        const written = await agentFilesApi.generate(trimmedProjectPath, payload);
        setResults(written);
        completeStep('ai-agent');
        setNotice({
          tone: 'success',
          title: 'Agent files generated',
          description: `${written.length} files written to ${trimmedProjectPath}.`,
        });
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to generate agent files',
          description: errorMessage(error),
        });
      } finally {
        setGenerating(false);
      }
    })();
  };

  const confirmGeneration = (): void => {
    if (!agentFilesApi || conflicts === null) {
      return;
    }

    setGenerating(true);

    void (async () => {
      try {
        const written = await agentFilesApi.generate(trimmedProjectPath, collectFiles(), strategy);
        setConflicts(null);
        setResults(written);
        completeStep('ai-agent');
        setNotice({
          tone: 'success',
          title: 'Agent files generated',
          description: `${written.length} files written to ${trimmedProjectPath}.`,
        });
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to generate agent files',
          description: errorMessage(error),
        });
      } finally {
        setGenerating(false);
      }
    })();
  };

  return (
    <>
      <PageHeader
        eyebrow={`Step ${step.index} of 5`}
        title={step.title}
        description={
          selectedFramework
            ? `Generate framework context and skills for ${selectedFramework.name} in the coding agent you use.`
            : step.description
        }
        actions={files ? <Badge variant="neutral">{files.length} files</Badge> : undefined}
      />

      {!selectedFramework ? (
        <FrameworkRequired description="Select a framework before generating agent context." />
      ) : !api || !agentFilesApi ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Agent files are unavailable"
          description="The AgentForge desktop bridge is unavailable. Restart the app and try again."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {AGENTS.map((agent) => {
              const selected = agent.id === agentId;
              const Icon = AGENT_ICONS[agent.id as AgentId] ?? Bot;

              return (
                <button
                  key={agent.id}
                  type="button"
                  aria-label={`Select ${agent.name}`}
                  aria-pressed={selected}
                  onClick={() => chooseAgent(agent)}
                  className={cn(
                    'focus-ring flex items-center gap-3.5 rounded border bg-surface p-4 text-left shadow-card transition-colors duration-120',
                    selected
                      ? 'border-accent ring-1 ring-accent'
                      : 'border-line hover:border-line-strong',
                  )}
                >
                  <span
                    className={cn(
                      'grid h-10 w-10 shrink-0 place-items-center rounded',
                      selected ? 'bg-accent-tint text-accent-hover' : 'bg-surface-muted text-muted',
                    )}
                  >
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-headline-sm text-foreground">{agent.name}</span>
                    <span className="truncate font-mono text-mono-sm text-muted">
                      {agent.fileHint}
                    </span>
                  </span>
                  {selected ? (
                    <CheckCircle2
                      size={18}
                      className="ml-auto shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  ) : agent.recommended ? (
                    <Badge variant="accent" className="ml-auto shrink-0">
                      Recommended
                    </Badge>
                  ) : null}
                </button>
              );
            })}
          </div>

          <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
            <Input
              label="Project folder"
              value={projectPath}
              onChange={(event) => setProjectPath(event.target.value)}
              hint="The folder that contains the generated project. Files are written inside it."
              error={folderError}
              leadingIcon={<Folder size={15} />}
              placeholder="Select the generated project folder"
              autoComplete="off"
              disabled={generating}
              containerClassName="min-w-0 flex-1"
              className="font-mono text-mono-sm"
            />
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                leadingIcon={<Folder size={15} />}
                loading={picking}
                disabled={generating || picking}
                onClick={chooseFolder}
              >
                Browse
              </Button>
              <Button
                leadingIcon={<FileCheck2 size={15} />}
                loading={generating}
                disabled={!canGenerate}
                onClick={generate}
              >
                Generate into project
              </Button>
            </div>
          </Card>

          {results ? (
            <Card className="border-success bg-success-tint p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={22}
                  className="mt-0.5 shrink-0 text-success"
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="text-headline-sm text-success-strong">Agent files generated</h2>
                  <p className="break-all text-body-sm text-success-strong">
                    {results.length} files written to {trimmedProjectPath}
                  </p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {results.map((result) => (
                      <li
                        key={result.path}
                        className="break-all font-mono text-mono-sm text-success-strong"
                      >
                        {result.path} — {result.status}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          ) : null}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <Card className="flex flex-col gap-5 p-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 border-b border-line pb-2.5">
                  <CardTitle>Skills</CardTitle>
                  <span className="font-mono text-mono-sm text-muted">
                    {selectedSkillIds.length} of {skills?.length ?? 0} selected
                  </span>
                </div>

                {skillsLoading ? (
                  <div className="flex flex-col gap-2" aria-label="Loading skills">
                    <Skeleton className="h-12 w-full rounded" />
                    <Skeleton className="h-12 w-full rounded" />
                    <Skeleton className="h-12 w-full rounded" />
                  </div>
                ) : skillsError ? (
                  <div role="alert" className="flex flex-col items-start gap-2">
                    <p className="text-body-sm text-danger-strong">{skillsError}</p>
                    <Button variant="secondary" size="sm" onClick={retrySkills}>
                      Retry
                    </Button>
                  </div>
                ) : skills && skills.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {skills.map((skill) => (
                      <Checkbox
                        key={skill.id}
                        label={skill.name}
                        description={skill.description}
                        checked={selectedSkillIds.includes(skill.id)}
                        onChange={() => toggleSkill(skill.id)}
                        containerClassName="rounded border border-line px-3 py-2"
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-body-sm text-muted">
                    This framework does not ship catalog skills.
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3 border-b border-line pb-2.5">
                  <CardTitle>Generated files</CardTitle>
                  <span className="font-mono text-mono-sm text-muted">
                    {selectedFiles.length} selected
                  </span>
                </div>

                {filesLoading ? (
                  <div className="flex flex-col gap-2" aria-label="Loading generated files">
                    <Skeleton className="h-9 w-full rounded" />
                    <Skeleton className="h-9 w-full rounded" />
                    <Skeleton className="h-9 w-full rounded" />
                  </div>
                ) : filesError ? (
                  <p role="alert" className="text-body-sm text-danger-strong">
                    {filesError}
                  </p>
                ) : files && files.length > 0 ? (
                  <ul className="flex flex-col gap-1">
                    {files.map((file) => {
                      const selected = isIncluded(file);
                      const active = activeFile?.path === file.path;

                      return (
                        <li key={file.path}>
                          <div
                            className={cn(
                              'flex items-center gap-2 rounded-btn px-2.5 py-1.5 transition-colors duration-120',
                              active ? 'bg-accent-tint' : 'hover:bg-surface-muted',
                              !selected && 'opacity-60',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleFile(file)}
                              aria-label={`Include ${file.path}`}
                              className="h-4 w-4 shrink-0 cursor-pointer rounded-sm border-line accent-accent focus:ring-2 focus:ring-accent"
                            />
                            <button
                              type="button"
                              onClick={() => setActivePath(file.path)}
                              aria-pressed={active}
                              className="focus-ring flex min-w-0 flex-1 items-center justify-between gap-2 rounded-sm text-left"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <FileText
                                  size={14}
                                  className="shrink-0 text-muted"
                                  aria-hidden="true"
                                />
                                <span className="truncate font-mono text-mono-sm text-foreground">
                                  {file.path}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-mono-sm text-muted">
                                {formatSize(file.content)}
                              </span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-body-sm text-muted">No files selected for this agent.</p>
                )}
              </div>
            </Card>

            <Card className="flex min-h-[420px] flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-4 py-2.5">
                <span className="min-w-0 truncate font-mono text-mono-md text-foreground">
                  {activeFile?.path ?? AGENT_PATHS[agentId].instructionsFile}
                </span>
                <Tabs
                  items={EDITOR_TABS}
                  value={tab}
                  onValueChange={setTab}
                  ariaLabel="File editor mode"
                />
              </div>

              {activeFile ? (
                tab === 'preview' ? (
                  <MarkdownPreview
                    content={activeContent}
                    className="max-h-[560px] overflow-y-auto p-5"
                  />
                ) : (
                  <textarea
                    value={activeContent}
                    onChange={(event) => editFile(activeFile, event.target.value)}
                    aria-label={`Edit ${activeFile.path}`}
                    spellCheck={false}
                    className="min-h-[420px] w-full flex-1 resize-y bg-surface p-4 font-mono text-mono-md leading-relaxed text-foreground focus:outline-none"
                  />
                )
              ) : (
                <div className="flex flex-1 items-center justify-center p-6">
                  <p className="text-body-sm text-muted">
                    Select a file in the checklist to preview or edit it.
                  </p>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <Modal
        open={conflicts !== null}
        onClose={() => setConflicts(null)}
        title="Existing files found"
        description="These files already exist in the project folder. AgentForge will not overwrite them without confirmation."
        footer={
          <>
            <Button variant="secondary" disabled={generating} onClick={() => setConflicts(null)}>
              Cancel
            </Button>
            <Button loading={generating} onClick={confirmGeneration}>
              Write files
            </Button>
          </>
        }
      >
        <ul className="flex flex-col gap-1.5">
          {conflicts?.map((conflict) => (
            <li
              key={conflict.path}
              className="rounded border border-line bg-surface-muted px-3 py-2 font-mono text-mono-sm text-foreground"
            >
              {conflict.path}
            </li>
          ))}
        </ul>

        <fieldset className="mt-5 flex flex-col gap-3">
          <legend className="text-label-sm uppercase tracking-[0.08em] text-muted">
            Choose how to continue
          </legend>
          <label className="flex cursor-pointer items-start gap-2.5 rounded border border-line px-3 py-2.5">
            <input
              type="radio"
              name="conflict-strategy"
              checked={strategy === 'overwrite'}
              onChange={() => setStrategy('overwrite')}
              className="mt-0.5 h-4 w-4 accent-accent focus:ring-2 focus:ring-accent"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-body-sm font-medium text-foreground">
                Overwrite existing files
              </span>
              <span className="text-body-sm text-muted">
                Replace the current contents with the generated Markdown.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 rounded border border-line px-3 py-2.5">
            <input
              type="radio"
              name="conflict-strategy"
              checked={strategy === 'append'}
              onChange={() => setStrategy('append')}
              className="mt-0.5 h-4 w-4 accent-accent focus:ring-2 focus:ring-accent"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-body-sm font-medium text-foreground">
                Append to existing files (merge)
              </span>
              <span className="text-body-sm text-muted">
                Keep the current contents and append the generated Markdown.
              </span>
            </span>
          </label>
        </fieldset>
      </Modal>

      {notice ? (
        <Toast
          tone={notice.tone}
          title={notice.title}
          description={notice.description}
          onClose={() => setNotice(null)}
        />
      ) : null}
    </>
  );
}
