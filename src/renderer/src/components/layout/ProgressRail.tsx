import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { SETUP_STEPS, formatCategory, type SetupStepId } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { FrameworkLogo } from '@renderer/components/ui';
import { cn } from '@renderer/lib/cn';

interface ProgressRailProps {
  currentStepId: SetupStepId;
}

export function ProgressRail({ currentStepId }: ProgressRailProps) {
  const completedSteps = useWorkspaceStore((state) => state.completedSteps);
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);

  return (
    <aside className="hidden w-rail shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="border-b border-line px-5 py-5">
        <p className="text-label-sm uppercase tracking-[0.08em] text-muted">Project setup</p>
        <h2 className="mt-1.5 text-headline-sm text-foreground">
          Configure stack &amp; AI context
        </h2>
      </div>

      <nav aria-label="Setup progress" className="relative flex-1 overflow-y-auto px-3 py-4">
        <span className="absolute bottom-12 left-9 top-12 w-px bg-line" aria-hidden="true" />
        <ol className="relative flex flex-col gap-1">
          {SETUP_STEPS.map((step) => {
            const current = step.id === currentStepId;
            const completed = !current && completedSteps.includes(step.id);
            const stateLabel = current ? 'In progress' : completed ? 'Complete' : 'Upcoming';

            return (
              <li key={step.id}>
                <Link
                  to={step.path}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'focus-ring relative flex items-center gap-3 rounded-btn p-2 transition-colors duration-120',
                    current ? 'bg-accent-tint' : 'hover:bg-surface-muted',
                  )}
                >
                  <span
                    className={cn(
                      'relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border text-label-sm font-medium',
                      current
                        ? 'border-accent bg-accent text-accent-foreground'
                        : completed
                          ? 'border-success bg-success-tint text-success-strong'
                          : 'border-line-strong bg-surface text-muted',
                    )}
                  >
                    {completed ? <Check size={15} aria-hidden="true" /> : step.index}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span
                      className={cn(
                        'truncate text-body-sm font-medium',
                        current
                          ? 'text-accent-hover'
                          : completed
                            ? 'text-foreground'
                            : 'text-muted',
                      )}
                    >
                      {step.label}
                    </span>
                    <span
                      className={cn(
                        'text-label-sm',
                        current
                          ? 'text-accent-hover'
                          : completed
                            ? 'text-success-strong'
                            : 'text-muted',
                      )}
                    >
                      {stateLabel}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="border-t border-line p-3">
        <div className="rounded border border-line bg-surface-muted p-3">
          <p className="text-label-sm uppercase tracking-[0.08em] text-muted">Selected</p>
          {selectedFramework ? (
            <div className="mt-1.5 flex items-center gap-2.5">
              <FrameworkLogo frameworkId={selectedFramework.id} size="sm" />
              <div className="flex min-w-0 flex-col">
                <p className="truncate text-body-sm font-medium text-foreground">
                  {selectedFramework.name} {selectedFramework.version}
                </p>
                <p className="truncate font-mono text-mono-sm text-muted">
                  {selectedFramework.language} · {formatCategory(selectedFramework.category)}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-1.5 text-body-sm text-muted">No framework selected.</p>
          )}
          <Link
            to="/framework"
            className="focus-ring mt-2.5 inline-flex rounded-sm text-label-md text-accent-hover hover:underline"
          >
            {selectedFramework ? 'Change selection' : 'Choose a framework'}
          </Link>
        </div>
        <p className="px-1 pt-3 text-label-sm text-muted">Local workspace</p>
      </div>
    </aside>
  );
}
