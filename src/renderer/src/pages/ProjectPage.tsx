import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Folder,
  FolderOpen,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  FrameworkManifest,
  ScaffoldOptions,
  ScaffoldPreview,
  ScaffoldSessionResult,
  ScaffoldSessionStatus,
  ScaffoldVariable,
} from '@shared/types';
import { formatCategory, getSetupStep } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Skeleton,
  Terminal,
  Toast,
  type BadgeVariant,
  type TerminalLine,
  type ToastTone,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/layout/PageHeader';
import { FrameworkRequired } from '@renderer/components/layout/FrameworkRequired';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';
type ScaffoldPhase = 'idle' | ScaffoldSessionStatus;

interface LoadStatus {
  frameworkId: string;
  state: Exclude<LoadState, 'idle'>;
  error: string | null;
}

interface PreviewState {
  key: string;
  preview: ScaffoldPreview | null;
  error: string | null;
}

interface Notice {
  tone: ToastTone;
  title: string;
  description?: string;
}

const PROJECT_NAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9_-])?$/;
const GROUP_ID_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/;
const ABSOLUTE_PATH_PATTERN = /^(?:[A-Za-z]:[\\/]|\\\\|\/)/;
const EXCLUDED_VARIABLES = new Set(['projectName', 'groupId']);
const MAX_LOG_LINES = 2000;

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

function formatTimestamp(value: string): string | undefined {
  const parsed = Date.parse(value);

  if (Number.isNaN(parsed)) {
    return undefined;
  }

  return new Date(parsed).toISOString().slice(11, 19);
}

function humanizeVariableName(name: string): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

function statusMeta(phase: ScaffoldPhase): { label: string; variant: BadgeVariant } {
  switch (phase) {
    case 'running':
      return { label: 'Running', variant: 'accent' };
    case 'completed':
      return { label: 'Completed', variant: 'success' };
    case 'failed':
      return { label: 'Failed', variant: 'danger' };
    case 'cancelled':
      return { label: 'Cancelled', variant: 'warning' };
    default:
      return { label: 'Ready', variant: 'neutral' };
  }
}

function optionVariable(variables: readonly ScaffoldVariable[]): ScaffoldVariable[] {
  return variables.filter((variable) => !EXCLUDED_VARIABLES.has(variable.name));
}

export function ProjectPage() {
  const step = getSetupStep('project');
  const api = window.agentForge ?? null;
  const scaffoldApi = api?.scaffold ?? null;
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const completeStep = useWorkspaceStore((state) => state.completeStep);
  const frameworkId = selectedFramework?.id ?? null;

  const [loadStatus, setLoadStatus] = useState<LoadStatus | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [manifest, setManifest] = useState<FrameworkManifest | null>(null);
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [groupId, setGroupId] = useState('');
  const [optionValues, setOptionValues] = useState<Record<string, string>>({});
  const [previewState, setPreviewState] = useState<PreviewState>({
    key: '',
    preview: null,
    error: null,
  });
  const [phase, setPhase] = useState<ScaffoldPhase>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [result, setResult] = useState<ScaffoldSessionResult | null>(null);
  const [logLines, setLogLines] = useState<TerminalLine[]>([]);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [picking, setPicking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const sessionRef = useRef<string | null>(null);
  const logSequence = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const settingsApi = window.agentForge?.settings;

    if (!settingsApi) {
      return;
    }

    void settingsApi
      .get()
      .then((settings) => {
        const defaultFolder = settings.defaultProjectsFolder;

        if (!cancelled && defaultFolder) {
          setFolder((current) => (current.trim().length > 0 ? current : defaultFolder));
        }
      })
      .catch((error: unknown) => {
        console.warn('Unable to load the default projects folder.', error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const trimmedName = name.trim();
  const trimmedFolder = folder.trim();
  const trimmedGroupId = groupId.trim();
  const variables = manifest?.scaffold.variables ?? [];
  const projectVariable = variables.find((variable) => variable.name === 'projectName');
  const groupVariable = variables.find((variable) => variable.name === 'groupId');
  const optionVariables = optionVariable(variables);
  const previewKey = manifest
    ? [manifest.id, trimmedName, trimmedFolder, trimmedGroupId, JSON.stringify(optionValues)].join(
        '\u0000',
      )
    : '';
  const preview = previewState.key === previewKey ? previewState.preview : null;
  const previewError = previewState.key === previewKey ? previewState.error : null;
  const loadState: LoadState =
    !api || !frameworkId
      ? 'idle'
      : loadStatus && loadStatus.frameworkId === frameworkId
        ? loadStatus.state
        : 'loading';
  const loadError = loadStatus?.frameworkId === frameworkId ? loadStatus.error : null;

  useEffect(() => {
    if (!scaffoldApi) {
      return;
    }

    const accept = (incomingSessionId: string): boolean => {
      if (sessionRef.current === null) {
        sessionRef.current = incomingSessionId;
        setSessionId(incomingSessionId);
        return true;
      }

      return sessionRef.current === incomingSessionId;
    };

    const unsubscribeOutput = scaffoldApi.onOutput((event) => {
      if (!accept(event.sessionId)) {
        return;
      }

      setLogLines((current) => {
        const line: TerminalLine = {
          id: `scaffold-log-${logSequence.current}`,
          text: event.line,
          stream: event.stream,
        };

        logSequence.current += 1;
        const timestamp = formatTimestamp(event.timestamp);

        if (timestamp) {
          line.timestamp = timestamp;
        }

        return [...current, line].slice(-MAX_LOG_LINES);
      });
    });

    const unsubscribeStatus = scaffoldApi.onStatus((event) => {
      if (!accept(event.sessionId)) {
        return;
      }

      setPhase(event.status);
    });

    return () => {
      unsubscribeOutput();
      unsubscribeStatus();
    };
  }, [scaffoldApi]);

  useEffect(() => {
    if (!api || !frameworkId) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const next = await api.catalog.get(frameworkId);

        if (cancelled) {
          return;
        }

        if (!next) {
          throw new Error(`Framework "${frameworkId}" was not found in the catalog.`);
        }

        const nameVariable = next.scaffold.variables.find(
          (variable) => variable.name === 'projectName',
        );
        const groupVariable = next.scaffold.variables.find(
          (variable) => variable.name === 'groupId',
        );
        const nextOptions: Record<string, string> = {};

        for (const variable of optionVariable(next.scaffold.variables)) {
          nextOptions[variable.name] = variable.default ?? '';
        }

        setManifest(next);
        setName(nameVariable?.default ?? '');
        setGroupId(groupVariable?.default ?? '');
        setOptionValues(nextOptions);
        setPreviewState({ key: '', preview: null, error: null });
        setPhase('idle');
        setSessionId(null);
        setResult(null);
        setLogLines([]);
        setStarting(false);
        setNotice(null);
        sessionRef.current = null;
        logSequence.current = 0;
        setLoadStatus({ frameworkId, state: 'ready', error: null });
      } catch (error) {
        if (!cancelled) {
          setLoadStatus({ frameworkId, state: 'error', error: errorMessage(error) });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [api, frameworkId, loadVersion]);

  useEffect(() => {
    if (!scaffoldApi || !manifest || loadState !== 'ready' || !trimmedName) {
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(() => {
      const options: ScaffoldOptions = {
        frameworkId: manifest.id,
        name: trimmedName,
        folder: trimmedFolder,
        groupId: trimmedGroupId,
        options: optionValues,
      };

      void scaffoldApi
        .preview(options)
        .then((next) => {
          if (!cancelled) {
            setPreviewState({ key: previewKey, preview: next, error: null });
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setPreviewState({ key: previewKey, preview: null, error: errorMessage(error) });
          }
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    loadState,
    manifest,
    optionValues,
    previewKey,
    scaffoldApi,
    trimmedFolder,
    trimmedGroupId,
    trimmedName,
  ]);

  const nameError = !trimmedName
    ? 'Project name is required.'
    : !PROJECT_NAME_PATTERN.test(trimmedName)
      ? 'Use letters, numbers, dots, dashes, or underscores.'
      : null;
  const folderError = !trimmedFolder
    ? 'Choose the folder that will contain the project.'
    : !ABSOLUTE_PATH_PATTERN.test(trimmedFolder)
      ? 'Use an absolute folder path.'
      : null;
  const groupIdError = !trimmedGroupId
    ? groupVariable
      ? 'Group ID is required for this framework.'
      : null
    : !GROUP_ID_PATTERN.test(trimmedGroupId)
      ? 'Use dot-separated identifiers such as com.example.'
      : null;
  const optionErrors = Object.fromEntries(
    optionVariables.map((variable) => [
      variable.name,
      optionValues[variable.name]?.trim()
        ? null
        : `${humanizeVariableName(variable.name)} is required.`,
    ]),
  ) as Record<string, string | null>;
  const hasOptionErrors = Object.values(optionErrors).some((value) => value !== null);

  const displayPhase: ScaffoldPhase = result?.status ?? phase;
  const busy = starting || displayPhase === 'running';
  const status = statusMeta(displayPhase);
  const canCreate =
    loadState === 'ready' &&
    manifest !== null &&
    !busy &&
    !nameError &&
    !folderError &&
    !groupIdError &&
    !hasOptionErrors &&
    preview !== null &&
    previewError === null;

  const chooseFolder = (): void => {
    if (!scaffoldApi || picking) {
      return;
    }

    setPicking(true);

    void (async () => {
      try {
        const selected = await scaffoldApi.pickFolder();

        if (selected) {
          setFolder(selected);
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

  const createProject = (): void => {
    if (!scaffoldApi || !manifest || !canCreate) {
      return;
    }

    const options: ScaffoldOptions = {
      frameworkId: manifest.id,
      name: trimmedName,
      folder: trimmedFolder,
      groupId: trimmedGroupId,
      options: optionValues,
    };

    sessionRef.current = null;
    logSequence.current = 0;
    setSessionId(null);
    setResult(null);
    setPhase('running');
    setStarting(true);
    setNotice(null);
    setLogLines(
      preview ? [{ id: 'scaffold-log-0', text: `$ ${preview.command}`, stream: 'system' }] : [],
    );
    logSequence.current = 1;

    void (async () => {
      try {
        const sessionResult = await scaffoldApi.start(options);

        sessionRef.current = sessionResult.sessionId;
        setSessionId(sessionResult.sessionId);
        setResult(sessionResult);
        setPhase(sessionResult.status);

        if (sessionResult.status === 'completed') {
          completeStep('project');
        } else if (sessionResult.status === 'failed') {
          setNotice({
            tone: 'danger',
            title: 'Scaffold failed',
            description: sessionResult.error ?? 'The scaffold command did not complete.',
          });
        } else if (sessionResult.status === 'cancelled') {
          setNotice({
            tone: 'warning',
            title: 'Scaffold cancelled',
            description: 'The command was stopped before it finished.',
          });
        }
      } catch (error) {
        sessionRef.current = null;
        setSessionId(null);
        setPhase('idle');
        setNotice({
          tone: 'danger',
          title: 'Unable to create the project',
          description: errorMessage(error),
        });
      } finally {
        setStarting(false);
      }
    })();
  };

  const cancelProject = (): void => {
    if (!scaffoldApi || !sessionId || cancelling) {
      return;
    }

    setCancelling(true);

    void (async () => {
      try {
        const accepted = await scaffoldApi.cancel(sessionId);

        if (!accepted) {
          setNotice({
            tone: 'warning',
            title: 'Session already stopped',
            description: 'The scaffold command is no longer running.',
          });
        }
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to cancel the scaffold',
          description: errorMessage(error),
        });
      } finally {
        setCancelling(false);
      }
    })();
  };

  const openResultFolder = (): void => {
    if (!scaffoldApi || !result || opening) {
      return;
    }

    setOpening(true);

    void (async () => {
      try {
        const opened = await scaffoldApi.openFolder(result.sessionId);

        if (!opened) {
          setNotice({
            tone: 'warning',
            title: 'Unable to open the folder',
            description: 'The output folder could not be opened. Check the path and try again.',
          });
        }
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to open the folder',
          description: errorMessage(error),
        });
      } finally {
        setOpening(false);
      }
    })();
  };

  const copyCommand = (): void => {
    if (!preview) {
      return;
    }

    void (async () => {
      try {
        await navigator.clipboard.writeText(preview.command);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      } catch {
        setNotice({
          tone: 'warning',
          title: 'Unable to copy the command',
          description: 'Clipboard access is unavailable in this window.',
        });
      }
    })();
  };

  const resetSession = (): void => {
    sessionRef.current = null;
    logSequence.current = 0;
    setSessionId(null);
    setResult(null);
    setPhase('idle');
    setLogLines([]);
    setStarting(false);
    setCancelling(false);
    setOpening(false);
    setCopied(false);
    setNotice(null);
  };

  const success = result?.status === 'completed';
  const failure = result?.status === 'failed' || result?.status === 'cancelled';

  return (
    <>
      <PageHeader
        eyebrow={`Step ${step.index} of 5`}
        title="Configure project"
        description={
          selectedFramework
            ? `Define the project name, folder, and catalog options for ${selectedFramework.name}. The scaffold command runs only after you create the project.`
            : step.description
        }
        actions={
          selectedFramework ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge variant={status.variant} dot role="status">
                {status.label}
              </Badge>
              {displayPhase === 'running' ? (
                <Button
                  variant="secondary"
                  leadingIcon={<XCircle size={15} />}
                  loading={cancelling}
                  disabled={!sessionId}
                  onClick={cancelProject}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      />

      {!selectedFramework ? (
        <FrameworkRequired description="Select a framework before scaffolding a project." />
      ) : !api || !scaffoldApi ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Scaffolding is unavailable"
          description="The AgentForge desktop bridge is unavailable. Restart the app and try again."
        />
      ) : loadState === 'loading' ? (
        <div
          className="grid gap-6 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]"
          aria-busy="true"
          aria-label="Loading scaffold configuration"
        >
          <Skeleton className="h-[440px] w-full rounded" />
          <Skeleton className="h-[320px] w-full rounded" />
        </div>
      ) : loadState === 'error' ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Unable to load the scaffold configuration"
          description={loadError ?? 'The catalog entry could not be read.'}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setLoadStatus(null);
                setLoadVersion((version) => version + 1);
              }}
            >
              Retry
            </Button>
          }
        />
      ) : !manifest ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Scaffold configuration missing"
          description="The selected framework has no scaffold definition."
        />
      ) : success && result ? (
        <>
          <Card className="border-success bg-success-tint p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <CheckCircle2
                  size={22}
                  className="mt-0.5 shrink-0 text-success"
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="text-headline-sm text-success-strong">
                    Project created successfully
                  </h2>
                  <p className="break-all font-mono text-mono-sm text-success-strong">
                    {result.outputPath}
                  </p>
                  {result.projectPath !== result.outputPath ? (
                    <p className="break-all text-body-sm text-success-strong">
                      Project directory: {result.projectPath}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  leadingIcon={<FolderOpen size={15} />}
                  loading={opening}
                  onClick={openResultFolder}
                >
                  Open folder
                </Button>
                <Button
                  variant="ghost"
                  leadingIcon={<RotateCcw size={15} />}
                  onClick={resetSession}
                >
                  Create another
                </Button>
              </div>
            </div>

            <dl className="mt-4 grid gap-3 border-t border-success pt-4 text-body-sm sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <dt className="text-label-sm uppercase tracking-[0.08em] text-success-strong">
                  Framework
                </dt>
                <dd className="text-success-strong">
                  {manifest.name} · {manifest.language} · {formatCategory(manifest.category)}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-label-sm uppercase tracking-[0.08em] text-success-strong">
                  Command
                </dt>
                <dd className="break-all font-mono text-mono-sm text-success-strong">
                  {result.command}
                </dd>
              </div>
            </dl>
          </Card>

          <Terminal title="Scaffold output" lines={logLines} />
        </>
      ) : (
        <>
          {failure && result ? (
            <div
              role="alert"
              className={
                result.status === 'failed'
                  ? 'flex items-start gap-3 rounded border border-danger bg-danger-tint p-4'
                  : 'flex items-start gap-3 rounded border border-warning bg-warning-tint p-4'
              }
            >
              <AlertTriangle
                size={18}
                className={
                  result.status === 'failed'
                    ? 'mt-0.5 shrink-0 text-danger'
                    : 'mt-0.5 shrink-0 text-warning'
                }
                aria-hidden="true"
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p
                  className={
                    result.status === 'failed'
                      ? 'text-body-sm font-medium text-danger-strong'
                      : 'text-body-sm font-medium text-warning-strong'
                  }
                >
                  {result.status === 'failed' ? 'Scaffold failed' : 'Scaffold cancelled'}
                </p>
                <p
                  className={
                    result.status === 'failed'
                      ? 'break-words text-body-sm text-danger-strong'
                      : 'break-words text-body-sm text-warning-strong'
                  }
                >
                  {result.error ??
                    'The command stopped before the project was created. Review the log and try again.'}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
            <Card className="flex flex-col gap-6 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Project name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  hint={projectVariable?.description}
                  error={nameError}
                  placeholder="my-project"
                  autoComplete="off"
                  required
                  disabled={busy}
                  className="font-mono text-mono-sm"
                />
                <Input
                  label="Group / package id"
                  value={groupId}
                  onChange={(event) => setGroupId(event.target.value)}
                  hint={
                    groupVariable?.description ??
                    'Only used by catalog templates that reference a group identifier.'
                  }
                  error={groupIdError}
                  placeholder="com.example"
                  autoComplete="off"
                  disabled={busy}
                  className="font-mono text-mono-sm"
                />
                <div className="sm:col-span-2">
                  <div className="flex items-end gap-2">
                    <Input
                      label="Location"
                      value={folder}
                      onChange={(event) => setFolder(event.target.value)}
                      hint="The scaffold runs in this folder and creates the project inside it."
                      error={folderError}
                      leadingIcon={<Folder size={15} />}
                      placeholder="Select a project folder"
                      autoComplete="off"
                      disabled={busy}
                      containerClassName="min-w-0 flex-1"
                      className="font-mono text-mono-sm"
                    />
                    <Button
                      variant="secondary"
                      leadingIcon={<Folder size={15} />}
                      loading={picking}
                      disabled={busy || picking}
                      onClick={chooseFolder}
                    >
                      Browse
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 border-t border-line pt-5">
                <CardHeader>
                  <CardTitle>Options</CardTitle>
                  <CardDescription>
                    Values declared by the catalog manifest. Defaults can be overridden before the
                    command runs.
                  </CardDescription>
                </CardHeader>

                {optionVariables.length === 0 ? (
                  <p className="rounded border border-line bg-surface-muted p-4 text-body-sm text-muted">
                    This catalog template does not declare additional options.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {optionVariables.map((variable) => (
                      <Input
                        key={variable.name}
                        label={humanizeVariableName(variable.name)}
                        value={optionValues[variable.name] ?? ''}
                        onChange={(event) =>
                          setOptionValues((current) => ({
                            ...current,
                            [variable.name]: event.target.value,
                          }))
                        }
                        hint={variable.description}
                        error={optionErrors[variable.name]}
                        autoComplete="off"
                        disabled={busy}
                        className="font-mono text-mono-sm"
                      />
                    ))}
                  </div>
                )}
              </div>
            </Card>

            <Card className="flex flex-col gap-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <CardTitle>Command preview</CardTitle>
                <Button
                  variant="secondary"
                  size="sm"
                  leadingIcon={copied ? <Check size={14} /> : <Copy size={14} />}
                  disabled={!preview}
                  onClick={copyCommand}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-label-sm uppercase tracking-[0.08em] text-muted">
                  Destination
                </span>
                <span className="break-all font-mono text-mono-sm text-muted">
                  {preview?.projectPath ?? (trimmedFolder || 'Choose a folder')}
                </span>
              </div>

              <pre className="w-full overflow-x-auto rounded border border-terminal-border bg-terminal p-3.5 font-mono text-mono-sm leading-relaxed text-terminal-foreground">
                <code className="whitespace-pre-wrap break-all">
                  {preview?.command ?? 'Complete the required fields to preview the command.'}
                </code>
              </pre>

              {previewError ? (
                <p className="text-body-sm text-danger-strong" role="alert">
                  {previewError}
                </p>
              ) : (
                <p className="text-body-sm text-muted">
                  The command runs in the selected folder with arguments passed directly. No shell
                  interpolation is used.
                </p>
              )}

              {displayPhase === 'running' ? (
                <Button
                  variant="secondary"
                  fullWidth
                  leadingIcon={<XCircle size={15} />}
                  loading={cancelling}
                  disabled={!sessionId}
                  onClick={cancelProject}
                >
                  Cancel scaffold
                </Button>
              ) : (
                <Button
                  fullWidth
                  leadingIcon={<Play size={15} />}
                  loading={starting}
                  disabled={!canCreate}
                  onClick={createProject}
                >
                  Create project
                </Button>
              )}
            </Card>
          </div>

          {logLines.length > 0 ? <Terminal title="Scaffold output" lines={logLines} /> : null}
        </>
      )}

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
