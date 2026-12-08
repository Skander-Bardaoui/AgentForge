import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  CheckResult,
  CheckStatus,
  FrameworkCheckResult,
  FrameworkManifest,
  InstallConfirmationRequest,
  InstallDecision,
} from '@shared/types';
import { getSetupStep } from '@renderer/lib/setup-steps';
import { findCheckResult, tallyRequirementResults } from '@renderer/lib/framework-checks';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import {
  Badge,
  Button,
  Card,
  CardTitle,
  EmptyState,
  Modal,
  Skeleton,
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

interface StatusMeta {
  label: string;
  variant: BadgeVariant;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

function requirementStatus(status: CheckStatus | null): StatusMeta {
  switch (status) {
    case 'installed':
      return { label: 'Installed', variant: 'success' };
    case 'outdated':
      return { label: 'Outdated', variant: 'warning' };
    default:
      return { label: 'Missing', variant: 'danger' };
  }
}

function RequirementStatusIcon({ status }: { status: CheckStatus | null }) {
  if (status === 'installed') {
    return <CheckCircle2 size={18} className="text-success" aria-hidden="true" />;
  }

  if (status === 'outdated') {
    return <AlertTriangle size={18} className="text-warning" aria-hidden="true" />;
  }

  return <XCircle size={18} className="text-danger" aria-hidden="true" />;
}

function getDetectedVersion(result: CheckResult | null): string {
  return result?.detectedVersion ?? 'Not detected';
}

export function FrameworkDetailPage() {
  const step = getSetupStep('environment');
  const api = window.agentForge ?? null;
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const frameworkId = selectedFramework?.id ?? null;
  const [manifest, setManifest] = useState<FrameworkManifest | null>(null);
  const [check, setCheck] = useState<FrameworkCheckResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [rechecking, setRechecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [installAction, setInstallAction] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<InstallConfirmationRequest | null>(
    null,
  );
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!api || !frameworkId) {
      return;
    }

    let cancelled = false;

    const load = async (): Promise<void> => {
      try {
        const [nextManifest, nextCheck] = await Promise.all([
          api.catalog.get(frameworkId),
          api.catalog.checkFramework(frameworkId),
        ]);

        if (cancelled) {
          return;
        }

        if (!nextManifest) {
          throw new Error(`Framework "${frameworkId}" was not found in the catalog.`);
        }

        setManifest(nextManifest);
        setCheck(nextCheck);
        setError(null);
        setCheckError(null);
      } catch (loadError) {
        if (!cancelled) {
          setError(errorMessage(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [api, frameworkId, reloadToken]);

  useEffect(() => {
    const installApi = api?.install;

    if (!installApi) {
      return;
    }

    return installApi.onConfirm((request) => {
      if (request.frameworkId === frameworkId) {
        setPendingConfirmation(request);
      }
    });
  }, [api, frameworkId]);

  const refreshCheck = useCallback(async (): Promise<FrameworkCheckResult | null> => {
    if (!api || !frameworkId) {
      return null;
    }

    return api.catalog.checkFramework(frameworkId);
  }, [api, frameworkId]);

  const handleRecheck = async (): Promise<void> => {
    if (rechecking || installAction) {
      return;
    }

    setRechecking(true);
    setCheckError(null);

    try {
      const nextCheck = await refreshCheck();

      if (nextCheck) {
        setCheck(nextCheck);
      }
    } catch (recheckError) {
      setCheckError(errorMessage(recheckError));
    } finally {
      setRechecking(false);
    }
  };

  const respondToConfirmation = (decision: InstallDecision): void => {
    const request = pendingConfirmation;
    const installApi = api?.install;

    if (!request || !installApi) {
      return;
    }

    setPendingConfirmation(null);

    void (async () => {
      try {
        const accepted = await installApi.respond(request.requestId, decision);

        if (!accepted) {
          setCheckError('The installation request is no longer pending.');
        }
      } catch (respondError) {
        setCheckError(errorMessage(respondError));
      }
    })();
  };

  const startInstall = (requirementIds?: readonly string[]): void => {
    if (!api || !frameworkId || installAction) {
      return;
    }

    setInstallAction(requirementIds?.[0] ?? 'all');
    setCheckError(null);
    setNotice(null);

    void (async () => {
      try {
        const result = await api.install.start(frameworkId, requirementIds);

        try {
          const nextCheck = await refreshCheck();

          if (nextCheck) {
            setCheck(nextCheck);
          }
        } catch (recheckError) {
          setCheckError(errorMessage(recheckError));
        }

        if (result.status === 'completed') {
          setNotice({
            tone: 'success',
            title: 'Installation complete',
            description: 'Requirement status was checked again.',
          });
        } else if (result.status === 'cancelled') {
          setNotice({
            tone: 'info',
            title: 'Installation cancelled',
            description: 'No further commands will run for this session.',
          });
        } else {
          const failedStep = result.steps.find((sessionStep) => sessionStep.status === 'failed');
          setNotice({
            tone: 'danger',
            title: 'Installation failed',
            description: failedStep?.error ?? 'One or more installation steps failed.',
          });
        }
      } catch (installError) {
        setNotice({
          tone: 'danger',
          title: 'Unable to start installation',
          description: errorMessage(installError),
        });
      } finally {
        setInstallAction(null);
        setPendingConfirmation(null);
      }
    })();
  };

  const retryLoad = (): void => {
    setError(null);
    setLoading(true);
    setReloadToken((token) => token + 1);
  };

  const checkResults = check?.results ?? [];
  const totals = tallyRequirementResults(checkResults);
  const targetVersion = manifest?.recommendedVersion ?? selectedFramework?.version ?? '';
  const installAllLabel =
    totals.missing > 0
      ? 'Install all missing'
      : totals.outdated > 0
        ? 'Update outdated tools'
        : 'All tools installed';
  const requirementNoteTitle =
    totals.actionable === 0
      ? 'Environment ready'
      : totals.actionable === 1
        ? '1 requirement needs attention'
        : `${totals.actionable} requirements need attention`;

  return (
    <>
      <PageHeader
        eyebrow={`Step ${step.index} of 5`}
        title={step.title}
        description={step.description}
        actions={
          selectedFramework ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge variant="neutral">{selectedFramework.name}</Badge>
              <label className="flex items-center gap-2 text-label-md text-muted">
                <span>Target version</span>
                <select
                  key={targetVersion}
                  defaultValue={targetVersion}
                  aria-label="Target version"
                  className="focus-ring h-8 rounded-btn border border-line bg-surface px-2.5 font-mono text-mono-sm text-foreground"
                >
                  <option value={targetVersion}>{targetVersion} (Recommended)</option>
                </select>
              </label>
            </div>
          ) : undefined
        }
      />

      {!selectedFramework ? (
        <FrameworkRequired description="Select a framework before checking the local environment." />
      ) : !api ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Environment checks are unavailable"
          description="The AgentForge desktop bridge is unavailable. Restart the app and try again."
        />
      ) : loading ? (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Checking environment">
          <Skeleton className="h-24 w-full rounded" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Skeleton className="h-96 w-full rounded" />
            <Skeleton className="h-64 w-full rounded" />
          </div>
        </div>
      ) : error ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Unable to load the environment"
          description={error}
          action={
            <Button variant="secondary" leadingIcon={<RefreshCw size={15} />} onClick={retryLoad}>
              Retry
            </Button>
          }
        />
      ) : manifest ? (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex min-w-[260px] flex-1 flex-col gap-2">
              <div className="flex items-center justify-between gap-4">
                <span className="text-body-sm font-medium text-foreground">
                  {totals.installed} of {totals.total} requirements met
                </span>
                <span className="font-mono text-mono-sm tabular-nums text-muted">
                  {totals.metPercent}%
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
                role="progressbar"
                aria-label="Requirements met"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={totals.metPercent}
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${totals.metPercent}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                leadingIcon={<RefreshCw size={15} />}
                loading={rechecking}
                disabled={Boolean(installAction)}
                onClick={() => void handleRecheck()}
              >
                Re-check
              </Button>
              <Button
                leadingIcon={<Download size={15} />}
                loading={installAction === 'all'}
                disabled={totals.actionable === 0 || installAction !== null}
                onClick={() => startInstall()}
              >
                {installAllLabel}
              </Button>
            </div>
          </Card>

          {checkError ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded border border-danger-tint bg-danger-tint p-4 text-body-sm text-danger-strong"
            >
              <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{checkError}</span>
            </div>
          ) : null}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead className="border-b border-line bg-surface-muted">
                    <tr className="text-label-md text-muted">
                      <th scope="col" className="px-4 py-3 font-medium">
                        Tool
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Required
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Detected
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {manifest.requirements.map((requirement) => {
                      const result = findCheckResult(check, requirement.id);
                      const status = requirementStatus(result?.status ?? null);
                      const busy = installAction === requirement.id;

                      return (
                        <tr
                          key={requirement.id}
                          className="transition-colors duration-120 hover:bg-surface-muted"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <RequirementStatusIcon status={result?.status ?? null} />
                              <div className="flex min-w-0 flex-col">
                                <span className="text-body-sm font-medium text-foreground">
                                  {requirement.name}
                                </span>
                                {result?.error ? (
                                  <span className="max-w-[260px] truncate text-label-md text-danger-strong">
                                    {result.error}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-mono-sm tabular-nums text-muted">
                            &gt;= {requirement.minVersion}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={
                                result?.detectedVersion
                                  ? 'font-mono text-mono-sm tabular-nums text-foreground'
                                  : 'text-body-sm text-muted'
                              }
                            >
                              {getDetectedVersion(result)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant={status.variant} dot role="status">
                              {status.label}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {result?.status === 'installed' ? (
                              <span className="text-body-sm text-success-strong">Verified</span>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                loading={busy}
                                disabled={installAction !== null}
                                aria-label={`Install ${requirement.name}`}
                                onClick={() => startInstall([requirement.id])}
                              >
                                {result?.status === 'outdated' ? 'Update' : 'Install'}
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2.5">
                <Info size={18} className="text-muted" aria-hidden="true" />
                <CardTitle>Notes</CardTitle>
              </div>

              <div className="mt-4 flex flex-col divide-y divide-line">
                <div className="pb-3">
                  <p className="text-body-sm font-medium text-foreground">{requirementNoteTitle}</p>
                  <p className="mt-1 text-body-sm text-muted">
                    {totals.actionable === 0
                      ? `All catalog requirements for ${manifest.name} are installed at a compatible version.`
                      : 'Install or update the highlighted tools before scaffolding the project.'}
                  </p>
                </div>

                <div className="py-3">
                  <p className="text-body-sm font-medium text-foreground">Target version</p>
                  <p className="mt-1 text-body-sm text-muted">
                    {manifest.name} {targetVersion} is pinned by this catalog manifest. Changing the
                    framework version requires a different manifest.
                  </p>
                </div>

                {totals.missing > 0 ? (
                  <div className="py-3">
                    <p className="text-body-sm font-medium text-foreground">Missing tools</p>
                    <p className="mt-1 text-body-sm text-muted">
                      {checkResults
                        .filter((result) => result.status === 'missing')
                        .map((result) => result.name)
                        .join(', ')}
                    </p>
                  </div>
                ) : null}

                <div className="flex items-start gap-2.5 pt-3">
                  <ShieldCheck
                    size={16}
                    className="mt-0.5 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <p className="text-body-sm text-muted">
                    Checks and install commands come from the catalog manifest. Each command is
                    confirmed before it runs.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : null}

      <Modal
        open={pendingConfirmation !== null}
        onClose={() => respondToConfirmation('cancel')}
        title="Confirm install command"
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
        {pendingConfirmation ? (
          <div className="flex flex-col gap-3">
            <p className="text-body-sm text-foreground">{pendingConfirmation.requirementName}</p>
            <pre className="overflow-x-auto rounded border border-terminal-border bg-terminal p-3 font-mono text-mono-sm text-terminal-foreground">
              {pendingConfirmation.command}
            </pre>
          </div>
        ) : null}
      </Modal>

      {pendingConfirmation === null && installAction ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-6 z-40 flex items-center gap-2 rounded border border-line bg-surface px-4 py-2.5 text-body-sm text-foreground shadow-overlay"
        >
          <Loader2 size={15} className="animate-spin text-accent" aria-hidden="true" />
          Running installation steps...
        </div>
      ) : null}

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
