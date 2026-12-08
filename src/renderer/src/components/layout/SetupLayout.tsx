import type { ReactNode } from 'react';
import type { SetupStepId } from '@renderer/lib/setup-steps';
import { AppHeader } from './AppHeader';
import { ProgressRail } from './ProgressRail';
import { SetupFooter } from './SetupFooter';

interface SetupLayoutProps {
  stepId: SetupStepId;
  children: ReactNode;
}

export function SetupLayout({ stepId, children }: SetupLayoutProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <AppHeader />
      <div className="flex min-h-0 flex-1">
        <ProgressRail currentStepId={stepId} />
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto flex w-full max-w-content flex-col gap-6">{children}</div>
          </main>
          <SetupFooter currentStepId={stepId} />
        </div>
      </div>
    </div>
  );
}
