import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Boxes, CheckCircle2, RotateCcw, Search } from 'lucide-react';
import type { FrameworkCategory, FrameworkCheckResult, FrameworkManifest } from '@shared/types';
import { formatCategory, getSetupStep, toFrameworkOption } from '@renderer/lib/setup-steps';
import { tallyRequirementResults } from '@renderer/lib/framework-checks';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { cn } from '@renderer/lib/cn';
import {
  Badge,
  Button,
  EmptyState,
  FrameworkLogo,
  Input,
  Skeleton,
  Tabs,
  type BadgeVariant,
  type TabItem,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/layout/PageHeader';

type CategoryFilter = 'all' | FrameworkCategory;

interface CheckSuccess {
  status: 'ready';
  result: FrameworkCheckResult;
}

interface CheckFailure {
  status: 'failed';
  message: string;
}

type CheckState = { status: 'checking' } | CheckSuccess | CheckFailure;

type CheckMap = Readonly<Record<string, CheckState>>;

const categoryTabs: readonly TabItem<CategoryFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'backend', label: 'Backend' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'fullstack', label: 'Fullstack' },
];

interface StatusMeta {
  label: string;
  variant: BadgeVariant;
  dot: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

function frameworkStatus(framework: FrameworkManifest, check: CheckState | undefined): StatusMeta {
  if (!check || check.status === 'checking') {
    return { label: 'Checking tools', variant: 'neutral', dot: false };
  }

  if (check.status === 'failed') {
    return { label: 'Check failed', variant: 'danger', dot: true };
  }

  const totals = tallyRequirementResults(check.result.results);

  if (totals.missing > 0) {
    return {
      label: `${totals.missing} tool${totals.missing === 1 ? '' : 's'} missing`,
      variant: 'danger',
      dot: true,
    };
  }

  if (totals.outdated > 0) {
    return {
      label: `${totals.outdated} outdated`,
      variant: 'warning',
      dot: true,
    };
  }

  if (totals.total === 0) {
    return {
      label: `${framework.requirements.length} requirements`,
      variant: 'neutral',
      dot: false,
    };
  }

  return { label: 'Ready', variant: 'success', dot: true };
}

export function CatalogPage() {
  const navigate = useNavigate();
  const step = getSetupStep('framework');
  const api = window.agentForge ?? null;
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const setSelectedFramework = useWorkspaceStore((state) => state.setSelectedFramework);
  const completeStep = useWorkspaceStore((state) => state.completeStep);
  const [frameworks, setFrameworks] = useState<FrameworkManifest[]>([]);
  const [checks, setChecks] = useState<CheckMap>({});
  const [loading, setLoading] = useState(api !== null);
  const [error, setError] = useState<string | null>(
    api ? null : 'The AgentForge desktop bridge is unavailable.',
  );
  const [reloadToken, setReloadToken] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');

  useEffect(() => {
    if (!api) {
      return;
    }

    let cancelled = false;

    const load = async (): Promise<void> => {
      try {
        const list = await api.catalog.list();

        if (cancelled) {
          return;
        }

        setFrameworks(list);
        setError(null);
        setLoading(false);
        setChecks(
          Object.fromEntries(list.map((framework) => [framework.id, { status: 'checking' }])),
        );

        const settled = await Promise.allSettled(
          list.map(async (framework) => ({
            id: framework.id,
            result: await api.catalog.checkFramework(framework.id),
          })),
        );

        if (cancelled) {
          return;
        }

        setChecks((current) => {
          const next: Record<string, CheckState> = { ...current };

          for (const [index, entry] of settled.entries()) {
            const framework = list[index];

            if (!framework) {
              continue;
            }

            if (entry.status === 'fulfilled') {
              next[framework.id] = { status: 'ready', result: entry.value.result };
            } else {
              next[framework.id] = {
                status: 'failed',
                message: errorMessage(entry.reason),
              };
            }
          }

          return next;
        });
      } catch (loadError) {
        if (cancelled) {
          return;
        }

        setError(errorMessage(loadError));
        setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [api, reloadToken]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: frameworks.length,
      backend: 0,
      frontend: 0,
      fullstack: 0,
    };

    for (const framework of frameworks) {
      counts[framework.category] += 1;
    }

    return counts;
  }, [frameworks]);

  const tabs = useMemo<readonly TabItem<CategoryFilter>[]>(
    () =>
      categoryTabs.map((tab) => ({
        ...tab,
        label: `${tab.label} (${categoryCounts[tab.value]})`,
      })),
    [categoryCounts],
  );

  const normalizedQuery = query.trim().toLowerCase();
  const visibleFrameworks = frameworks.filter((framework) => {
    const matchesCategory = category === 'all' || framework.category === category;
    const matchesQuery =
      normalizedQuery.length === 0 ||
      `${framework.name} ${framework.description} ${framework.language}`
        .toLowerCase()
        .includes(normalizedQuery);

    return matchesCategory && matchesQuery;
  });

  const resetFilters = (): void => {
    setQuery('');
    setCategory('all');
  };

  const retry = (): void => {
    setChecks({});
    setFrameworks([]);
    setError(null);
    setLoading(true);
    setReloadToken((token) => token + 1);
  };

  const selectFramework = (framework: FrameworkManifest): void => {
    setSelectedFramework(toFrameworkOption(framework));
    completeStep('framework');
    navigate('/environment');
  };

  return (
    <>
      <PageHeader
        eyebrow={`Step ${step.index} of 5`}
        title={step.title}
        description={step.description}
        actions={
          <Badge variant="neutral">
            {loading ? 'Loading catalog' : `${frameworks.length} frameworks`}
          </Badge>
        }
      />

      {error ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Unable to load the framework catalog"
          description={error}
          action={
            <Button variant="secondary" leadingIcon={<RotateCcw size={15} />} onClick={retry}>
              Retry
            </Button>
          }
        />
      ) : loading ? (
        <div
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
          aria-label="Loading frameworks"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="rounded border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-5 w-20 rounded-sm" />
              </div>
              <Skeleton className="mt-5 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-4/5" />
              <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                <Skeleton className="h-5 w-24 rounded-sm" />
                <Skeleton className="h-8 w-20 rounded-btn" />
              </div>
            </div>
          ))}
        </div>
      ) : frameworks.length === 0 ? (
        <EmptyState
          icon={<Boxes size={20} />}
          title="The catalog is empty"
          description="No framework manifests were found. Add a manifest to the catalog directory and retry."
          action={
            <Button variant="secondary" leadingIcon={<RotateCcw size={15} />} onClick={retry}>
              Reload catalog
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              leadingIcon={<Search size={15} />}
              placeholder="Filter frameworks"
              aria-label="Search frameworks"
              containerClassName="w-full md:w-72"
            />
            <Tabs
              items={tabs}
              value={category}
              onValueChange={setCategory}
              ariaLabel="Filter by category"
            />
          </div>

          {visibleFrameworks.length === 0 ? (
            <EmptyState
              icon={<Search size={20} />}
              title="No frameworks match those filters"
              description="Try a different name, language, or category."
              action={
                <Button
                  variant="secondary"
                  leadingIcon={<RotateCcw size={15} />}
                  onClick={resetFilters}
                >
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleFrameworks.map((framework) => {
                const check = checks[framework.id];
                const status = frameworkStatus(framework, check);
                const selected = selectedFramework?.id === framework.id;

                return (
                  <article
                    key={framework.id}
                    className={cn(
                      'group flex flex-col gap-4 rounded border bg-surface p-5 shadow-card transition-colors duration-120',
                      selected
                        ? 'border-accent ring-1 ring-accent'
                        : 'border-line hover:border-line-strong',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <FrameworkLogo
                          frameworkId={framework.id}
                          selected={selected}
                          className="transition-transform duration-120 group-hover:scale-105"
                        />
                        <div className="flex min-w-0 flex-col">
                          <span className="flex items-baseline gap-1.5">
                            <h2 className="truncate text-headline-sm text-foreground">
                              {framework.name}
                            </h2>
                            <span className="text-label-md text-muted">
                              {framework.recommendedVersion}
                            </span>
                          </span>
                          <span className="text-label-md text-muted">
                            {framework.language} · {formatCategory(framework.category)}
                          </span>
                        </div>
                      </div>
                      {selected ? (
                        <CheckCircle2
                          size={18}
                          className="shrink-0 text-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>

                    <p className="line-clamp-3 text-body-sm text-muted">{framework.description}</p>

                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      <Badge variant="neutral">{framework.language}</Badge>
                      <Badge variant="neutral">{formatCategory(framework.category)}</Badge>
                      <Badge
                        variant={status.variant}
                        dot={status.dot}
                        role="status"
                        title={check?.status === 'failed' ? check.message : undefined}
                        className="ml-auto"
                      >
                        {status.label}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-label-md text-muted">
                        {framework.requirements.length} requirements
                      </span>
                      <Button
                        size="sm"
                        aria-label={`Select ${framework.name}`}
                        onClick={() => selectFramework(framework)}
                      >
                        Select
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
