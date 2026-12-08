import type { CheckResult, FrameworkCheckResult } from '@shared/types';

export interface RequirementTotals {
  installed: number;
  missing: number;
  outdated: number;
  total: number;
  actionable: number;
  metPercent: number;
}

export function tallyRequirementResults(results: readonly CheckResult[]): RequirementTotals {
  let installed = 0;
  let missing = 0;
  let outdated = 0;

  for (const result of results) {
    if (result.status === 'installed') {
      installed += 1;
    } else if (result.status === 'outdated') {
      outdated += 1;
    } else {
      missing += 1;
    }
  }

  const total = results.length;

  return {
    installed,
    missing,
    outdated,
    total,
    actionable: missing + outdated,
    metPercent: total === 0 ? 0 : Math.round((installed / total) * 100),
  };
}

export function findCheckResult(
  check: FrameworkCheckResult | null,
  requirementId: string,
): CheckResult | null {
  return check?.results.find((result) => result.requirementId === requirementId) ?? null;
}
