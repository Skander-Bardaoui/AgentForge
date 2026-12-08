import { useEffect, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Loader2,
  MinusCircle,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { InstallDecision, InstallStep, InstallStepStatus } from '@shared/types';
import { getSetupStep } from '@renderer/lib/setup-steps';
import {
  buildInstallPlan,
  createInitialInstallationState,
  installationReducer,
  type InstallationPhase,
} from '@renderer/lib/installation-reducer';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardTitle,
  EmptyState,
  Modal,
  Skeleton,
  Terminal,
  Toast,
  type BadgeVariant,
  type ToastTone,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/layout/PageHeader';
import { FrameworkRequired } from '@renderer/components/layout/FrameworkRequired';

interface Notice {
  tone: ToastTone;
  title: string;
  description?: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

function phaseStatus(phase: InstallationPhase): { label: string; variant: BadgeVariant } {
  switch (phase) {
    case 'running':
    case 'pending':
      return { label: 'Running', variant: 'accent' };
    case 'completed':
      return { label: 'Completed', variant: 'success' };
    case 'failed':
      return { label: 'Failed', variant: 'danger' };
    case 'cancelled':
      return { label: 'Cancelled', variant: 'warning' };
    default:
      return { label: 'Not started', variant: 'neutral' };
  }
}

function stepStatusMeta(status: InstallStepStatus): { label: string; variant: BadgeVariant } {
  switch (status) {
    case 'running':
      return { label: 'Running', variant: 'accent' };
    case 'done':
      return { label: 'Installed', variant: 'success' };
    case 'failed':
      return { label: 'Failed', variant: 'danger' };
    case 'skipped':
      return { label: 'Skipped', variant: 'warning' };
    default:
      return { label: 'Pending', variant: 'neutral' };
  }
}

function StepStatusIcon({ status }: { status: InstallStepStatus }) {
  switch (status) {
    case 'running':
      return <Loader2 size={18} className="animate-spin text-accent" aria-hidden="true" />;
    case 'done':
      return <CheckCircle2 size={18} className="text-success" aria-hidden="true" />;
    case 'failed':
      return <XCircle size={18} className="text-danger" aria-hidden="true" />;
    case 'skipped':
      return <MinusCircle size={18} className="text-muted" aria-hidden="true" />;
    default:
      return <Circle size={18} className="text-muted" aria-hidden="true" />;
  }
}

const stepToneClasses: Record<InstallStepStatus, string> = {
  pending: 'border-line bg-surface',
  running: 'border-accent bg-accent-tint',
  done: 'border-line bg-surface-muted',
  failed: 'border-danger bg-danger-tint',
  skipped: 'border-line bg-surface',
};

const summaryIconClasses: Record<'completed' | 'failed' | 'cancelled', string> = {
  completed: 'text-success',
  failed: 'text-danger',
  cancelled: 'text-warning',
};

function SummaryIcon({ phase }: { phase: 'completed' | 'failed' | 'cancelled' }) {
  const className = `mt-0.5 shrink-0 ${summaryIconClasses[phase]}`;

  if (phase === 'completed') {
    return <CheckCircle2 size={22} className={className} aria-hidden="true" />;
  }

  if (phase === 'failed') {
    return <XCircle size={22} className={className} aria-hidden="true" />;
  }

  return <AlertTriangle size={22} className={className} aria-hidden="true" />;
}

function summaryTitle(phase: 'completed' | 'failed' | 'cancelled'): string {
  if (phase === 'completed') {
    return 'Installation complete';
  }

  if (phase === 'failed') {
    return 'Installation finished with failures';
  }

  return 'Installation cancelled';
}

interface StepRowProps {
  step: InstallStep;
  index: number;
  retryingStepId: string | null;
  onRetry: (stepId: string) => void;
}

function StepRow({ step, index, retryingStepId, onRetry }: StepRowProps) {
  const meta = stepStatusMeta(step.status);
  const busy = retryingStepId === step.id;

  return (
    <li
      className={`flex items-start justify-between gap-3 rounded border p-3 transition-colors duration-120 ${stepToneClasses[step.status]}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-6 w-6 shrink-0 place-items-center font-mono text-label-sm text-muted">
          {index + 1}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-body-sm font-medium text-foreground">{step.name}</span>
          <code className="truncate font-mono text-mono-sm text-muted">{step.command}</code>
          {step.error ? (
            <span className="text-label-md text-danger-strong">{step.error}</span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="flex items-center gap-1.5">
          <StepStatusIcon status={step.status} />
          <Badge variant={meta.variant} dot>
            {meta.label}
          </Badge>
        </span>
        {step.status === 'done' && step.check?.detectedVersion ? (
          <span className="font-mono text-mono-sm tabular-nums text-muted">
            {step.check.detectedVersion}
          </span>
        ) : null}
        {step.status === 'failed' ? (
          <Button
            variant="ghost"
            size="sm"
            leadingIcon={<RotateCcw size={13} />}
            loading={busy}
            disabled={retryingStepId !== null}
            aria-label={`Retry ${step.name}`}
            onClick={() => onRetry(step.id)}
          >
            Retry
          </Button>
        ) : null}
      </div>
    </li>
  );
}

export function InstallationPage() {
  const step = getSetupStep('installation');
  const navigate = useNavigate();
  const api = window.agentForge ?? null;
  const installApi = api?.install ?? null;
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const completeStep = useWorkspaceStore((state) => state.completeStep);
  const frameworkId = selectedFramework?.id ?? null;

  const [state, dispatch] = useReducer(
    installationReducer,
    undefined,
    createInitialInstallationState,
  );
  const [planLoading, setPlanLoading] = useState(true);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planToken, setPlanToken] = useState(0);
  const [retryingStepId, setRetryingStepId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!installApi) {
      return;
    }

    const unsubscribers = [
      installApi.onConfirm((request) => dispatch({ type: 'confirm-request', request })),
      installApi.onOutput((event) => dispatch({ type: 'output', event })),
      installApi.onStepStatus((event) => dispatch({ type: 'step-status', event })),
      installApi.onCheckResult((event) => dispatch({ type: 'check-result', event })),
      installApi.onSessionStatus((event) => dispatch({ type: 'session-status', event })),
    ];

    return () => {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }
    };
  }, [installApi]);

  useEffect(() => {
    if (!api || !frameworkId) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const [manifest, platform, check] = await Promise.all([
          api.catalog.get(frameworkId),
          api.environment.getPlatform(),
          api.catalog.checkFramework(frameworkId),
        ]);

        if (cancelled) {
          return;
        }

        if (!manifest) {
          throw new Error(`Framework "${frameworkId}" was not found in the catalog.`);
        }

        dispatch({
          type: 'plan',
          frameworkId,
          steps: buildInstallPlan(manifest, check, platform),
        });
        setPlanError(null);
      } catch (loadError) {
        if (!cancelled) {
          setPlanError(errorMessage(loadError));
        }
      } finally {
        if (!cancelled) {
          setPlanLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [api, frameworkId, planToken]);

  const retryPlan = (): void => {
    setPlanLoading(true);
    setPlanError(null);
    setPlanToken((token) => token + 1);
  };

  const startInstallation = (): void => {
    if (!installApi || !frameworkId || planLoading || planError || state.steps.length === 0) {
      return;
    }

    dispatch({ type: 'start', frameworkId });
    setNotice(null);

    void (async () => {
      try {
        const result = await installApi.start(frameworkId);
        dispatch({ type: 'session-result', result });
      } catch (error) {
        dispatch({ type: 'start-failed' });
        setNotice({
          tone: 'danger',
          title: 'Unable to start installation',
          description: errorMessage(error),
        });
      }
    })();
  };

  const respondToConfirmation = (decision: InstallDecision): void => {
    const request = state.pendingConfirmation;

    if (!request || !installApi) {
      return;
    }

    dispatch({ type: 'confirmation-responded' });

    void (async () => {
      try {
        const accepted = await installApi.respond(request.requestId, decision);

        if (!accepted) {
          setNotice({
            tone: 'warning',
            title: 'Confirmation expired',
            description: 'The installer is no longer waiting for this command.',
          });
        }
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to respond to the installer',
          description: errorMessage(error),
        });
      }
    })();
  };

  const cancelInstallation = (): void => {
    const sessionId = state.sessionId;

    if (!installApi || !sessionId || cancelling) {
      return;
    }

    setCancelling(true);

    void (async () => {
      try {
        const accepted = await installApi.cancel(sessionId);

        if (!accepted) {
          setNotice({
            tone: 'warning',
            title: 'Session already stopped',
            description: 'The installation is no longer running.',
          });
        }
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to cancel installation',
          description: errorMessage(error),
        });
      } finally {
        setCancelling(false);
      }
    })();
  };

  const retryStep = (stepId: string): void => {
    const sessionId = state.sessionId;

    if (!installApi || !sessionId || retryingStepId || state.phase === 'running') {
      return;
    }

    setRetryingStepId(stepId);
    setNotice(null);

    void (async () => {
      try {
        const result = await installApi.retryStep(sessionId, stepId);
        dispatch({ type: 'session-result', result });
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to retry the step',
          description: errorMessage(error),
        });
      } finally {
        setRetryingStepId(null);
      }
    })();
  };

  const continueToProject = (): void => {
    if (state.phase === 'completed' || state.steps.length === 0) {
      completeStep('installation');
    }

    navigate('/project');
  };

  const status = phaseStatus(state.phase);
  const completedCount = state.steps.filter((entry) => entry.status === 'done').length;
  const skippedCount = state.steps.filter((entry) => entry.status === 'skipped').length;
  const failedSteps = state.steps.filter((entry) => entry.status === 'failed');
  const firstFailedStep = failedSteps[0] ?? null;
  const failedStepIndex = firstFailedStep
    ? state.steps.findIndex((entry) => entry.id === firstFailedStep.id)
    : -1;
  const summaryPhase =
    state.phase === 'completed' || state.phase === 'failed' || state.phase === 'cancelled'
      ? state.phase
      : null;

  return (
    <>
      <PageHeader
        eyebrow={`Step ${step.index} of 5`}
        title="Tool installation"
        description={
          selectedFramework
            ? `Installing missing and outdated dependencies for ${selectedFramework.name}. Each privileged command requires confirmation.`
            : step.description
        }
        actions={
          selectedFramework ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge variant={status.variant} dot role="status">
                {status.label}
              </Badge>
              {state.phase === 'running' ? (
                <Button
                  variant="secondary"
                  leadingIcon={<XCircle size={15} />}
                  loading={cancelling}
                  disabled={!state.sessionId}
                  onClick={cancelInstallation}
                >
                  Cancel installation
                </Button>
              ) : state.phase === 'idle' && state.steps.length > 0 && !planLoading ? (
                <Button leadingIcon={<Play size={15} />} onClick={startInstallation}>
                  Start installation
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      />

      {!selectedFramework ? (
        <FrameworkRequired description="Select a framework before installing local tooling." />
      ) : !api || !installApi ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Installation is unavailable"
          description="The AgentForge desktop bridge is unavailable. Restart the app and try again."
        />
      ) : planLoading ? (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Preparing install plan">
          <Skeleton className="h-24 w-full rounded" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Skeleton className="h-96 w-full rounded" />
            <Skeleton className="h-80 w-full rounded" />
          </div>
        </div>
      ) : planError ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Unable to prepare the install plan"
          description={planError}
          action={
            <Button variant="secondary" leadingIcon={<RefreshCw size={15} />} onClick={retryPlan}>
              Retry
            </Button>
          }
        />
      ) : state.steps.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={20} />}
          title="No installation needed"
          description={`Every requirement for ${selectedFramework.name} is already installed.`}
          action={<Button onClick={continueToProject}>Continue to project</Button>}
        />
      ) : (
        <>
          {firstFailedStep && state.phase !== 'running' ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-4 rounded border border-danger bg-danger-tint p-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <AlertTriangle
                  size={18}
                  className="mt-0.5 shrink-0 text-danger"
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-body-sm font-medium text-danger-strong">
                    Step {failedStepIndex + 1} failed: {firstFailedStep.name}
                    {failedSteps.length > 1 ? ` (+${failedSteps.length - 1} more)` : ''}
                  </p>
                  <p className="break-words text-body-sm text-danger-strong">
                    <span className="font-mono text-mono-sm">{firstFailedStep.command}</span>
                    {firstFailedStep.error ? ` — ${firstFailedStep.error}` : null}
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<RotateCcw size={14} />}
                loading={retryingStepId === firstFailedStep.id}
                disabled={retryingStepId !== null}
                onClick={() => retryStep(firstFailedStep.id)}
              >
                Retry step
              </Button>
            </div>
          ) : null}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div className="flex flex-col gap-1">
                  <CardTitle>Execution queue</CardTitle>
                  <CardDescription>Commands run only after you confirm each step.</CardDescription>
                </div>
                <span className="shrink-0 font-mono text-mono-sm tabular-nums text-muted">
                  {completedCount} / {state.steps.length} complete
                </span>
              </div>

              <ol className="flex flex-col gap-2 p-4">
                {state.steps.map((entry, index) => (
                  <StepRow
                    key={entry.id}
                    step={entry}
                    index={index}
                    retryingStepId={retryingStepId}
                    onRetry={retryStep}
                  />
                ))}
              </ol>
            </Card>

            <div className="flex flex-col gap-4">
              <Terminal title="Installation output" lines={state.logLines} />

              <div className="flex items-start gap-3 rounded border border-line bg-surface p-4">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <p className="text-body-sm text-muted">
                  Commands come from the catalog manifest, stream output after redaction, and are
                  written to a per-session log in the app data directory.
                </p>
              </div>
            </div>
          </div>

          {summaryPhase ? (
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <SummaryIcon phase={summaryPhase} />
                  <div className="flex flex-col gap-1">
                    <CardTitle>{summaryTitle(summaryPhase)}</CardTitle>
                    <CardDescription>
                      {summaryPhase === 'completed'
                        ? `${completedCount} of ${state.steps.length} steps completed${skippedCount > 0 ? `, ${skippedCount} skipped` : ''}.`
                        : summaryPhase === 'failed'
                          ? `${failedSteps.length} of ${state.steps.length} steps failed. Review the errors above and retry.`
                          : `The session stopped after ${completedCount} of ${state.steps.length} steps.`}
                    </CardDescription>
                  </div>
                </div>
                <Button trailingIcon={<ArrowRight size={15} />} onClick={continueToProject}>
                  Continue to project
                </Button>
              </div>

              <ul className="mt-4 flex flex-col divide-y divide-line border-t border-line">
                {state.steps.map((entry) => {
                  const meta = stepStatusMeta(entry.status);

                  return (
                    <li key={entry.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <StepStatusIcon status={entry.status} />
                        <span className="truncate text-body-sm text-foreground">{entry.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {entry.status === 'done' && entry.check?.detectedVersion ? (
                          <span className="font-mono text-mono-sm tabular-nums text-muted">
                            {entry.check.detectedVersion}
                          </span>
                        ) : null}
                        {entry.error ? (
                          <span className="max-w-[320px] truncate text-label-md text-danger-strong">
                            {entry.error}
                          </span>
                        ) : null}
                        <Badge variant={meta.variant} dot>
                          {meta.label}
                        </Badge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}
        </>
      )}

      <Modal
        open={state.pendingConfirmation !== null}
        onClose={() => respondToConfirmation('cancel')}
        title="Run command?"
        description="AgentForge will run this catalog-defined command on your machine."
        footer={
          <>
            <Button variant="secondary" onClick={() => respondToConfirmation('cancel')}>
              Cancel
            </Button>
            <Button variant="ghost" onClick={() => respondToConfirmation('skip')}>
              Skip step
            </Button>
            <Button onClick={() => respondToConfirmation('confirm')}>Run command</Button>
          </>
        }
      >
        {state.pendingConfirmation ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-body-sm font-medium text-foreground">
                {state.pendingConfirmation.requirementName}
              </span>
              <Badge variant="neutral">Catalog command</Badge>
            </div>
            <pre className="overflow-x-auto rounded border border-terminal-border bg-terminal p-3 font-mono text-mono-sm text-terminal-foreground">
              {state.pendingConfirmation.command}
            </pre>
            <p className="text-body-sm text-muted">
              Cancel stops the session. Skip marks this step as skipped and continues with the next
              one.
            </p>
          </div>
        ) : null}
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
