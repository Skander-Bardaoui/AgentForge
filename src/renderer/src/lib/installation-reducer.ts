import type {
  FrameworkCheckResult,
  FrameworkManifest,
  InstallCheckResultEvent,
  InstallConfirmationRequest,
  InstallOutputEvent,
  InstallSessionResult,
  InstallSessionStatus,
  InstallSessionStatusEvent,
  InstallStep,
  InstallStepStatusEvent,
  SupportedPlatform,
} from '@shared/types';

export type InstallationLogStream = 'stdout' | 'stderr' | 'system';

export interface InstallationLogLine {
  id: string;
  text: string;
  stream: InstallationLogStream;
  timestamp?: string;
}

export type InstallationPhase = 'idle' | InstallSessionStatus;

export interface InstallationState {
  phase: InstallationPhase;
  sessionId: string | null;
  frameworkId: string | null;
  steps: readonly InstallStep[];
  logLines: readonly InstallationLogLine[];
  pendingConfirmation: InstallConfirmationRequest | null;
  finishedAt: string | null;
  activeStepId: string | null;
  logSequence: number;
}

interface LogEntry {
  stream: InstallationLogStream;
  text: string;
  timestamp?: string;
}

export type InstallationAction =
  | { type: 'plan'; frameworkId: string; steps: readonly InstallStep[] }
  | { type: 'start'; frameworkId: string }
  | { type: 'start-failed' }
  | { type: 'confirm-request'; request: InstallConfirmationRequest }
  | { type: 'confirmation-responded' }
  | { type: 'output'; event: InstallOutputEvent }
  | { type: 'step-status'; event: InstallStepStatusEvent }
  | { type: 'check-result'; event: InstallCheckResultEvent }
  | { type: 'session-status'; event: InstallSessionStatusEvent }
  | { type: 'session-result'; result: InstallSessionResult };

const MAX_LOG_LINES = 2000;

const FINAL_SESSION_STATUSES: readonly InstallSessionStatus[] = [
  'completed',
  'failed',
  'cancelled',
];

export function createInitialInstallationState(): InstallationState {
  return {
    phase: 'idle',
    sessionId: null,
    frameworkId: null,
    steps: [],
    logLines: [],
    pendingConfirmation: null,
    finishedAt: null,
    activeStepId: null,
    logSequence: 0,
  };
}

export function isFinalSessionStatus(status: InstallationPhase): boolean {
  return (FINAL_SESSION_STATUSES as readonly InstallationPhase[]).includes(status);
}

export function buildInstallPlan(
  manifest: FrameworkManifest,
  check: FrameworkCheckResult,
  platform: SupportedPlatform,
): InstallStep[] {
  const actionable = new Map(
    check.results
      .filter((result) => result.status !== 'installed')
      .map((result) => [result.requirementId, result]),
  );

  return manifest.requirements
    .filter((requirement) => actionable.has(requirement.id))
    .map((requirement) => ({
      id: requirement.id,
      requirementId: requirement.id,
      name: requirement.name,
      command: requirement.install[platform],
      status: 'pending',
      exitCode: null,
      error: null,
      check: actionable.get(requirement.id) ?? null,
    }));
}

function appendEntries(state: InstallationState, entries: readonly LogEntry[]): InstallationState {
  if (entries.length === 0) {
    return state;
  }

  let sequence = state.logSequence;
  const additions = entries.map((entry) => {
    const line: InstallationLogLine = {
      id: `log-${sequence}`,
      text: entry.text,
      stream: entry.stream,
    };

    if (entry.timestamp) {
      line.timestamp = entry.timestamp;
    }

    sequence += 1;
    return line;
  });

  return {
    ...state,
    logLines: [...state.logLines, ...additions].slice(-MAX_LOG_LINES),
    logSequence: sequence,
  };
}

function formatTimestamp(iso: string): string | undefined {
  const parsed = Date.parse(iso);

  if (Number.isNaN(parsed)) {
    return undefined;
  }

  return new Date(parsed).toISOString().slice(11, 19);
}

function finalLogText(status: InstallSessionStatus): string | null {
  switch (status) {
    case 'completed':
      return 'Installation session completed.';
    case 'failed':
      return 'Installation session failed.';
    case 'cancelled':
      return 'Installation session cancelled.';
    default:
      return null;
  }
}

function isForeignSession(state: InstallationState, sessionId: string): boolean {
  return state.sessionId !== null && state.sessionId !== sessionId;
}

export function installationReducer(
  state: InstallationState,
  action: InstallationAction,
): InstallationState {
  switch (action.type) {
    case 'plan': {
      if (state.phase !== 'idle' || state.sessionId !== null) {
        return state;
      }

      const readyText = 'Ready. Start the installation to run catalog commands.';
      const alreadyReady = state.logLines.some((line) => line.text === readyText);
      const entries: LogEntry[] = alreadyReady ? [] : [{ stream: 'system', text: readyText }];

      return appendEntries(
        { ...state, frameworkId: action.frameworkId, steps: action.steps },
        entries,
      );
    }

    case 'start': {
      return appendEntries(
        {
          ...state,
          phase: 'running',
          sessionId: null,
          frameworkId: action.frameworkId,
          pendingConfirmation: null,
          finishedAt: null,
          activeStepId: null,
          logLines: [],
          logSequence: 0,
          steps: state.steps.map((step) => ({
            ...step,
            status: 'pending',
            exitCode: null,
            error: null,
            check: null,
          })),
        },
        [{ stream: 'system', text: 'Installation session starting.' }],
      );
    }

    case 'start-failed': {
      return appendEntries(
        { ...state, phase: 'idle', pendingConfirmation: null, activeStepId: null },
        [{ stream: 'stderr', text: 'The installation session could not be started.' }],
      );
    }

    case 'confirm-request': {
      if (isForeignSession(state, action.request.sessionId)) {
        return state;
      }

      return appendEntries(
        {
          ...state,
          sessionId: state.sessionId ?? action.request.sessionId,
          phase: 'running',
          pendingConfirmation: action.request,
        },
        [{ stream: 'system', text: `Awaiting confirmation: ${action.request.command}` }],
      );
    }

    case 'confirmation-responded': {
      if (!state.pendingConfirmation) {
        return state;
      }

      return { ...state, pendingConfirmation: null };
    }

    case 'output': {
      if (isForeignSession(state, action.event.sessionId) || action.event.line.trim() === '') {
        return state;
      }

      return appendEntries({ ...state, sessionId: state.sessionId ?? action.event.sessionId }, [
        {
          stream: action.event.stream,
          text: action.event.line,
          timestamp: formatTimestamp(action.event.timestamp),
        },
      ]);
    }

    case 'step-status': {
      if (isForeignSession(state, action.event.sessionId)) {
        return state;
      }

      const incoming = action.event.step;
      const existing = state.steps.find((step) => step.id === incoming.id);
      const entries: LogEntry[] = [];

      if (incoming.status === 'running' && existing?.status !== 'running') {
        entries.push({ stream: 'system', text: `$ ${incoming.command}` });
      }

      if (incoming.status === 'failed' && existing?.status !== 'failed') {
        entries.push({
          stream: 'stderr',
          text: incoming.error
            ? `${incoming.name} failed: ${incoming.error}`
            : `${incoming.name} failed.`,
        });
      }

      if (incoming.status === 'skipped' && existing?.status !== 'skipped') {
        entries.push({ stream: 'system', text: `Skipped ${incoming.name}.` });
      }

      return appendEntries(
        {
          ...state,
          sessionId: state.sessionId ?? action.event.sessionId,
          phase: state.phase === 'idle' ? 'running' : state.phase,
          steps: existing
            ? state.steps.map((step) => (step.id === incoming.id ? incoming : step))
            : [...state.steps, incoming],
          activeStepId:
            incoming.status === 'running'
              ? incoming.id
              : state.activeStepId === incoming.id
                ? null
                : state.activeStepId,
        },
        entries,
      );
    }

    case 'check-result': {
      if (isForeignSession(state, action.event.sessionId)) {
        return state;
      }

      const step = state.steps.find((entry) => entry.id === action.event.stepId);

      if (!step) {
        return state;
      }

      const check = action.event.check;
      const text =
        check.status === 'installed'
          ? `${check.name} verified${check.detectedVersion ? ` (${check.detectedVersion})` : ''}.`
          : `${check.name} is still ${check.status} after the command.`;

      return appendEntries(
        {
          ...state,
          steps: state.steps.map((entry) =>
            entry.id === action.event.stepId ? { ...entry, check } : entry,
          ),
        },
        [{ stream: check.status === 'installed' ? 'system' : 'stderr', text }],
      );
    }

    case 'session-status': {
      if (isForeignSession(state, action.event.sessionId)) {
        return state;
      }

      const { status, finishedAt } = action.event;
      const final = status === 'completed' || status === 'failed' || status === 'cancelled';
      const text = final && state.phase !== status ? finalLogText(status) : null;

      return appendEntries(
        {
          ...state,
          sessionId: state.sessionId ?? action.event.sessionId,
          phase: status,
          finishedAt: finishedAt ?? state.finishedAt,
          pendingConfirmation: final ? null : state.pendingConfirmation,
          activeStepId: final ? null : state.activeStepId,
        },
        text ? [{ stream: 'system', text }] : [],
      );
    }

    case 'session-result': {
      if (isForeignSession(state, action.result.sessionId)) {
        return state;
      }

      const { result } = action;
      const final =
        result.status === 'completed' ||
        result.status === 'failed' ||
        result.status === 'cancelled';
      const text = final && state.phase !== result.status ? finalLogText(result.status) : null;

      return appendEntries(
        {
          ...state,
          sessionId: result.sessionId,
          frameworkId: result.frameworkId,
          phase: result.status,
          steps: result.steps.length > 0 ? result.steps : state.steps,
          finishedAt: result.finishedAt,
          pendingConfirmation: final ? null : state.pendingConfirmation,
          activeStepId: final ? null : state.activeStepId,
        },
        text ? [{ stream: 'system', text }] : [],
      );
    }

    default:
      return state;
  }
}
