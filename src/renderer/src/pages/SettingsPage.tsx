import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Database,
  Folder,
  Info,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { APP_NAME, APP_LANGUAGES, DEFAULT_REMOTE_CATALOG_URL } from '@shared/constants';
import type {
  AppInfo,
  CatalogUpdateProgressEvent,
  CatalogUpdateStatus,
  ThemeSource,
} from '@shared/types';
import { LANGUAGES, type Language } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
  Tabs,
  Toast,
  buttonClassName,
  type TabItem,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/layout/PageHeader';
import { cn } from '@renderer/lib/cn';

type SettingsSection = 'general' | 'catalog' | 'paths' | 'about';
type UpdateState = 'idle' | 'running' | 'success' | 'error';

const themeTabs: readonly TabItem<ThemeSource>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const sections: readonly { id: SettingsSection; label: string; icon: typeof Database }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'catalog', label: 'Catalog', icon: Database },
  { id: 'paths', label: 'Paths', icon: Folder },
  { id: 'about', label: 'About', icon: Info },
];

const stageLabels: Record<CatalogUpdateProgressEvent['stage'], string> = {
  downloading: 'Downloading',
  verifying: 'Verifying checksum',
  validating: 'Validating manifests',
  installing: 'Installing',
  completed: 'Completed',
  failed: 'Failed',
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function validateCatalogUrl(value: string): string | null {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    return 'Use an HTTPS GitHub repository URL such as https://github.com/owner/repo.';
  }

  const segments = url.pathname.split('/').filter((segment) => segment.length > 0);

  if (
    url.protocol !== 'https:' ||
    (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') ||
    url.port.length > 0 ||
    url.username.length > 0 ||
    url.password.length > 0 ||
    url.search.length > 0 ||
    url.hash.length > 0 ||
    segments.length !== 2
  ) {
    return 'Use an HTTPS GitHub repository URL such as https://github.com/owner/repo.';
  }

  return null;
}

function validateFolder(value: string): string | null {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return null;
  }

  return /^(?:[A-Za-z]:[\\/]|\\\\|\/)/.test(trimmed) ? null : 'Use an absolute folder path.';
}

function formatTimestamp(value: string | null): string {
  if (!value) {
    return 'Not synchronized yet';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Not synchronized yet';
  }

  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function SettingsPage() {
  const themeSource = useWorkspaceStore((state) => state.settings.themeSource);
  const language = useWorkspaceStore((state) => state.settings.language);
  const setThemeSource = useWorkspaceStore((state) => state.setThemeSource);
  const setLanguage = useWorkspaceStore((state) => state.setLanguage);
  const resetWorkspace = useWorkspaceStore((state) => state.resetWorkspace);

  const [section, setSection] = useState<SettingsSection>('catalog');
  const [loading, setLoading] = useState(() => Boolean(window.agentForge));
  const [loadError, setLoadError] = useState<string | null>(() =>
    window.agentForge ? null : 'Settings are available only inside the desktop application.',
  );

  const [catalogUrl, setCatalogUrl] = useState(DEFAULT_REMOTE_CATALOG_URL);
  const [catalogUrlError, setCatalogUrlError] = useState<string | null>(null);
  const [status, setStatus] = useState<CatalogUpdateStatus | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState>('idle');
  const [progress, setProgress] = useState<CatalogUpdateProgressEvent | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const [folderDraft, setFolderDraft] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [folderSaving, setFolderSaving] = useState(false);
  const [folderNotice, setFolderNotice] = useState(false);

  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [resetNotice, setResetNotice] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const api = window.agentForge;

    if (!api) {
      return;
    }

    void api.settings
      .get()
      .then((saved) => {
        if (cancelled) {
          return;
        }

        setCatalogUrl(saved.remoteCatalogUrl);
        setFolderDraft(saved.defaultProjectsFolder ?? '');
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(`Unable to load settings: ${errorMessage(error)}`);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    void api.catalog
      .getUpdateStatus()
      .then((current) => {
        if (!cancelled) {
          setStatus(current);
        }
      })
      .catch((error: unknown) => {
        console.warn('Unable to read the catalog update status.', error);
      });

    void api
      .getAppInfo()
      .then((info) => {
        if (!cancelled) {
          setAppInfo(info);
        }
      })
      .catch((error: unknown) => {
        console.warn('Unable to read the application info.', error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLanguageChange = (value: string): void => {
    const nextLanguage = LANGUAGES.find((option) => option.id === value);

    if (nextLanguage) {
      setLanguage(nextLanguage.id as Language);
    }
  };

  const handleUpdateCatalog = async (): Promise<void> => {
    const api = window.agentForge;

    if (!api) {
      return;
    }

    const validationError = validateCatalogUrl(catalogUrl);

    if (validationError) {
      setCatalogUrlError(validationError);
      return;
    }

    setCatalogUrlError(null);
    setUpdateState('running');
    setUpdateError(null);
    setProgress(null);

    const unsubscribe = api.catalog.onUpdateProgress((event) => {
      setProgress(event);

      if (event.stage === 'failed') {
        setUpdateState('error');
        setUpdateError(event.message);
      }
    });

    try {
      const saved = await api.settings.update({
        remoteCatalogUrl: catalogUrl.trim(),
      });
      setCatalogUrl(saved.remoteCatalogUrl);
      const nextStatus = await api.catalog.update();
      setStatus(nextStatus);
      setUpdateState('success');
    } catch (error) {
      setUpdateState('error');
      setUpdateError(errorMessage(error));
    } finally {
      unsubscribe();
    }
  };

  const handleBrowseFolder = async (): Promise<void> => {
    const api = window.agentForge;

    if (!api) {
      return;
    }

    try {
      const chosen = await api.scaffold.pickFolder();

      if (chosen) {
        setFolderDraft(chosen);
        setFolderError(null);
        setFolderNotice(false);
      }
    } catch (error) {
      setFolderError(errorMessage(error));
    }
  };

  const handleSaveFolder = async (): Promise<void> => {
    const api = window.agentForge;

    if (!api) {
      return;
    }

    const validationError = validateFolder(folderDraft);

    if (validationError) {
      setFolderError(validationError);
      return;
    }

    setFolderError(null);
    setFolderSaving(true);

    try {
      const saved = await api.settings.update({
        defaultProjectsFolder: folderDraft.trim().length > 0 ? folderDraft.trim() : null,
      });
      setFolderDraft(saved.defaultProjectsFolder ?? '');
      setFolderNotice(true);
    } catch (error) {
      setFolderError(errorMessage(error));
    } finally {
      setFolderSaving(false);
    }
  };

  const handleResetWorkspace = (): void => {
    resetWorkspace();
    setResetNotice(true);
  };

  const statusBadge =
    status?.source === 'remote' ? (
      <Badge variant="success" dot>
        Synced
      </Badge>
    ) : (
      <Badge variant="neutral">Bundled catalog</Badge>
    );

  return (
    <>
      <PageHeader
        title="Settings"
        description="Configure application defaults, the remote framework catalog, and local toolchain paths."
        actions={
          <>
            <Badge variant="neutral">Saved locally</Badge>
            <Link to="/framework" className={buttonClassName({ variant: 'secondary', size: 'md' })}>
              <ArrowLeft size={16} aria-hidden="true" />
              Back to setup
            </Link>
          </>
        }
      />

      {loadError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded border border-danger bg-danger-tint p-3.5 text-body-sm text-danger-strong"
        >
          <span className="flex items-center gap-2.5">
            <AlertTriangle size={16} aria-hidden="true" />
            {loadError}
          </span>
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <nav
          aria-label="Settings sections"
          className="flex flex-col gap-1 rounded border border-line bg-surface p-2 shadow-card lg:col-span-3"
        >
          {sections.map((entry) => {
            const Icon = entry.icon;
            const selected = section === entry.id;

            return (
              <button
                key={entry.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => setSection(entry.id)}
                className={cn(
                  'focus-ring flex w-full items-center gap-2.5 rounded-btn px-3 py-2 text-left text-body-sm transition-colors duration-120',
                  selected
                    ? 'bg-accent-tint text-accent-hover'
                    : 'text-muted hover:bg-surface-muted hover:text-foreground',
                )}
              >
                <Icon size={16} aria-hidden="true" />
                {entry.label}
              </button>
            );
          })}
        </nav>

        <div className="rounded border border-line bg-surface p-6 shadow-card lg:col-span-9">
          {loading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="mt-4 h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : section === 'general' ? (
            <section aria-labelledby="settings-general-heading" className="flex flex-col gap-6">
              <div className="border-b border-line pb-4">
                <h2 id="settings-general-heading" className="text-headline-md text-foreground">
                  General
                </h2>
                <p className="mt-0.5 text-body-sm text-muted">
                  Interface appearance, language, and local workspace state.
                </p>
              </div>

              <div className="grid items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <p className="text-body-sm font-medium text-foreground">Theme</p>
                  <p className="mt-0.5 text-body-sm text-muted">Applies immediately.</p>
                </div>
                <div className="sm:col-span-8">
                  <Tabs
                    items={themeTabs}
                    value={themeSource}
                    onValueChange={setThemeSource}
                    ariaLabel="Theme"
                  />
                </div>
              </div>

              <div className="grid items-center gap-4 border-t border-line pt-5 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="interface-language"
                    className="text-body-sm font-medium text-foreground"
                  >
                    Language
                  </label>
                  <p className="mt-0.5 text-body-sm text-muted">Stored with your settings.</p>
                </div>
                <div className="sm:col-span-8">
                  <select
                    id="interface-language"
                    value={language}
                    onChange={(event) => handleLanguageChange(event.target.value)}
                    className="h-9 w-full rounded-btn border border-line bg-surface px-3 text-body-sm text-foreground shadow-card transition-colors duration-120 hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    {LANGUAGES.filter((option) =>
                      (APP_LANGUAGES as readonly string[]).includes(option.id),
                    ).map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-body-sm text-muted">
                    Interface strings are currently English while translations are prepared.
                  </p>
                </div>
              </div>

              <div className="grid items-center gap-4 border-t border-line pt-5 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <p className="text-body-sm font-medium text-foreground">Workspace state</p>
                  <p className="mt-0.5 text-body-sm text-muted">
                    Clears selections and completed setup steps on this device.
                  </p>
                </div>
                <div className="sm:col-span-8">
                  <Button variant="danger" size="sm" onClick={handleResetWorkspace}>
                    Reset workspace
                  </Button>
                </div>
              </div>
            </section>
          ) : section === 'catalog' ? (
            <section aria-labelledby="settings-catalog-heading" className="flex flex-col gap-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h2 id="settings-catalog-heading" className="text-headline-md text-foreground">
                    Remote catalog
                  </h2>
                  <p className="mt-0.5 text-body-sm text-muted">
                    Synchronize framework manifests, toolchain requirements, and official agent
                    skills.
                  </p>
                </div>
                {statusBadge}
              </div>

              {updateError ? (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 rounded border border-danger bg-danger-tint p-3.5"
                >
                  <div className="flex items-start gap-2.5 text-body-sm text-danger-strong">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{updateError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUpdateError(null)}
                    className="focus-ring -m-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-btn text-danger-strong hover:bg-danger-tint"
                    aria-label="Dismiss catalog update error"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <div className="flex flex-col divide-y divide-line">
                <div className="grid items-start gap-4 py-4 first:pt-0 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="catalog-url"
                      className="text-body-sm font-medium text-foreground"
                    >
                      Remote URL
                    </label>
                    <span className="mt-0.5 block text-body-sm text-muted">
                      HTTPS GitHub repository with a catalog.sha256 file
                    </span>
                  </div>
                  <div className="sm:col-span-8">
                    <Input
                      id="catalog-url"
                      type="url"
                      value={catalogUrl}
                      onChange={(event) => {
                        setCatalogUrl(event.target.value);
                        setCatalogUrlError(null);
                        setUpdateError(null);
                      }}
                      error={catalogUrlError}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="https://github.com/owner/repo"
                      className="font-mono text-mono-sm"
                    />
                  </div>
                </div>

                <div className="grid items-start gap-4 py-4 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <p className="text-body-sm font-medium text-foreground">Synchronization</p>
                    <span className="mt-0.5 block text-body-sm text-muted">
                      Last successful update
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-8">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-mono-sm tabular-nums text-foreground">
                        {formatTimestamp(status?.lastUpdatedAt ?? null)}
                      </span>
                      <span className="text-body-sm text-muted">
                        {status?.frameworkCount != null
                          ? `${status.frameworkCount} frameworks installed`
                          : 'Using the catalog bundled with the application'}
                        {status?.backupAvailable ? ' · Rollback backup available' : ''}
                      </span>
                    </div>
                    <Button
                      variant="primary"
                      size="md"
                      leadingIcon={<RefreshCw size={16} aria-hidden="true" />}
                      loading={updateState === 'running'}
                      onClick={() => void handleUpdateCatalog()}
                    >
                      Update catalog
                    </Button>
                  </div>
                </div>
              </div>

              {updateState !== 'idle' && progress ? (
                <div aria-live="polite" className="rounded border border-line bg-surface-muted p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-body-sm text-foreground">
                      {updateState === 'success' ? (
                        <CheckCircle2 size={16} className="text-success" aria-hidden="true" />
                      ) : updateState === 'error' ? (
                        <AlertTriangle size={16} className="text-danger" aria-hidden="true" />
                      ) : (
                        <RefreshCw
                          size={16}
                          className="animate-spin text-accent"
                          aria-hidden="true"
                        />
                      )}
                      {stageLabels[progress.stage]}
                    </span>
                    <span className="font-mono text-mono-sm tabular-nums text-muted">
                      {progress.percent === null ? 'Working' : `${progress.percent}%`}
                    </span>
                  </div>
                  <p className="mt-1 text-body-sm text-muted">{progress.message}</p>
                  <div
                    role="progressbar"
                    aria-label="Catalog update progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress.percent ?? undefined}
                    className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"
                  >
                    <div
                      className={cn(
                        'h-full rounded-full bg-accent transition-[width] duration-200',
                        progress.percent === null ? 'w-2/5 animate-pulse' : null,
                      )}
                      style={
                        progress.percent === null ? undefined : { width: `${progress.percent}%` }
                      }
                    />
                  </div>
                </div>
              ) : null}
            </section>
          ) : section === 'paths' ? (
            <section aria-labelledby="settings-paths-heading" className="flex flex-col gap-6">
              <div className="border-b border-line pb-4">
                <h2 id="settings-paths-heading" className="text-headline-md text-foreground">
                  Paths
                </h2>
                <p className="mt-0.5 text-body-sm text-muted">
                  Default location used when creating a new project.
                </p>
              </div>

              <div className="grid items-start gap-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="projects-folder"
                    className="text-body-sm font-medium text-foreground"
                  >
                    Default projects folder
                  </label>
                  <p className="mt-0.5 text-body-sm text-muted">
                    Absolute path on this machine. Leave empty to always choose manually.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:col-span-8">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="projects-folder"
                      value={folderDraft}
                      onChange={(event) => {
                        setFolderDraft(event.target.value);
                        setFolderError(null);
                        setFolderNotice(false);
                      }}
                      error={folderError}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="C:\Users\you\projects"
                      containerClassName="flex-1"
                      className="font-mono text-mono-sm"
                    />
                    <div className="flex shrink-0 gap-2">
                      <Button variant="secondary" onClick={() => void handleBrowseFolder()}>
                        Browse
                      </Button>
                      <Button
                        variant="primary"
                        loading={folderSaving}
                        onClick={() => void handleSaveFolder()}
                      >
                        Save path
                      </Button>
                    </div>
                  </div>
                  {folderNotice ? (
                    <p
                      role="status"
                      className="flex items-center gap-1.5 text-body-sm text-success-strong"
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      Default projects folder saved.
                    </p>
                  ) : null}
                </div>
              </div>
            </section>
          ) : (
            <section aria-labelledby="settings-about-heading" className="flex flex-col gap-6">
              <div className="border-b border-line pb-4">
                <h2 id="settings-about-heading" className="text-headline-md text-foreground">
                  About {APP_NAME}
                </h2>
                <p className="mt-0.5 text-body-sm text-muted">
                  Desktop workspace for configuring frameworks, verifying toolchains, and generating
                  AI agent context.
                </p>
              </div>
              <dl className="grid gap-3 font-mono text-mono-sm text-muted sm:grid-cols-2">
                <div>
                  <dt className="text-label-sm uppercase tracking-[0.08em]">Version</dt>
                  <dd className="mt-0.5 text-foreground">{appInfo?.version ?? '0.1.0'}</dd>
                </div>
                <div>
                  <dt className="text-label-sm uppercase tracking-[0.08em]">Platform</dt>
                  <dd className="mt-0.5 text-foreground">{appInfo?.platform ?? 'unknown'}</dd>
                </div>
                <div>
                  <dt className="text-label-sm uppercase tracking-[0.08em]">Electron</dt>
                  <dd className="mt-0.5 text-foreground">
                    {appInfo?.versions.electron ?? 'unknown'}
                  </dd>
                </div>
                <div>
                  <dt className="text-label-sm uppercase tracking-[0.08em]">Node</dt>
                  <dd className="mt-0.5 text-foreground">{appInfo?.versions.node ?? 'unknown'}</dd>
                </div>
              </dl>
              <Card className="p-4">
                <CardHeader>
                  <CardTitle>Local-first storage</CardTitle>
                  <CardDescription>
                    Settings, the downloaded catalog, and installer logs stay on this device.
                  </CardDescription>
                </CardHeader>
              </Card>
            </section>
          )}
        </div>
      </div>

      {resetNotice ? (
        <Toast
          tone="success"
          title="Workspace reset"
          description="Selections and completed setup steps were cleared."
          onClose={() => setResetNotice(false)}
        />
      ) : null}
    </>
  );
}
