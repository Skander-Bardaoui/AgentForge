import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import {
  SETUP_STEPS,
  getSetupStep,
  getStepNeighbor,
  type SetupStepId,
} from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { Button } from '@renderer/components/ui';

interface SetupFooterProps {
  currentStepId: SetupStepId;
}

export function SetupFooter({ currentStepId }: SetupFooterProps) {
  const navigate = useNavigate();
  const completeStep = useWorkspaceStore((state) => state.completeStep);
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const currentStep = getSetupStep(currentStepId);
  const previousStep = getStepNeighbor(currentStepId, -1);
  const nextStep = getStepNeighbor(currentStepId, 1);
  const isFinalStep = nextStep === null;
  const requiresFramework = currentStepId === 'framework' && !selectedFramework;

  const handleContinue = (): void => {
    if (requiresFramework) {
      return;
    }

    completeStep(currentStepId);
    navigate(nextStep?.path ?? '/skills?setup=complete');
  };

  return (
    <footer className="shrink-0 border-t border-line bg-surface px-4 py-3 lg:px-8">
      <div className="mx-auto flex w-full max-w-content items-center justify-between gap-3">
        <Button
          variant="secondary"
          leadingIcon={<ArrowLeft size={15} />}
          disabled={!previousStep}
          onClick={() => previousStep && navigate(previousStep.path)}
        >
          Back
        </Button>

        <span className="hidden text-label-md text-muted sm:inline">
          Step {currentStep.index} of {SETUP_STEPS.length}
        </span>

        <div className="flex items-center gap-3">
          {requiresFramework ? (
            <span className="hidden text-body-sm text-muted md:inline">
              Choose a framework to continue.
            </span>
          ) : null}
          <Button
            trailingIcon={isFinalStep ? <Check size={15} /> : <ArrowRight size={15} />}
            disabled={requiresFramework}
            onClick={handleContinue}
          >
            {isFinalStep ? 'Finish setup' : 'Continue'}
          </Button>
        </div>
      </div>
    </footer>
  );
}
