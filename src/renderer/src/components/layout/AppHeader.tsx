import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, ChevronRight, Search, Settings } from 'lucide-react';
import { APP_NAME } from '@shared/constants';
import { SETUP_STEPS } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { BrandMark, Button, buttonClassName } from '@renderer/components/ui';
import { PreferencesMenu } from './PreferencesMenu';

interface Breadcrumb {
  label: string;
  to?: string;
}

export function AppHeader() {
  const location = useLocation();
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const setSearchOpen = useWorkspaceStore((state) => state.setSearchOpen);

  const activeStep = SETUP_STEPS.find((step) => location.pathname.startsWith(step.path));
  const isSkills = location.pathname.startsWith('/skills');
  const isSettings = location.pathname.startsWith('/settings');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setSearchOpen]);

  const crumbs: Breadcrumb[] = [{ label: 'Workspace', to: '/framework' }];

  if (activeStep) {
    if (selectedFramework) {
      crumbs.push({ label: `${selectedFramework.name} ${selectedFramework.version}` });
    }
    crumbs.push({ label: `${activeStep.index}. ${activeStep.label}` });
  } else if (isSkills) {
    crumbs.push({ label: 'Skills library' });
  } else if (isSettings) {
    crumbs.push({ label: 'Settings' });
  }

  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to="/framework"
          className="focus-ring flex shrink-0 items-center gap-2 rounded-btn"
          aria-label={`${APP_NAME} home`}
        >
          <span className="grid h-7 w-7 place-items-center rounded-btn bg-accent text-accent-foreground">
            <BrandMark className="h-5 w-5" />
          </span>
          <span className="text-body-md font-semibold tracking-tight text-foreground">
            {APP_NAME}
          </span>
        </Link>

        <span className="hidden h-5 w-px shrink-0 bg-line sm:block" aria-hidden="true" />

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 lg:flex">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;

            return (
              <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                {index > 0 ? (
                  <ChevronRight size={14} className="shrink-0 text-muted" aria-hidden="true" />
                ) : null}
                {crumb.to && !last ? (
                  <Link
                    to={crumb.to}
                    className="focus-ring truncate rounded-sm text-body-sm text-muted transition-colors duration-120 hover:text-foreground"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    className={
                      last
                        ? 'truncate text-body-sm font-medium text-foreground'
                        : 'truncate text-body-sm text-muted'
                    }
                    aria-current={last ? 'page' : undefined}
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="focus-ring hidden h-8 w-52 items-center gap-2 rounded-btn border border-line bg-surface-muted px-2.5 text-body-sm text-muted transition-colors duration-120 hover:border-line-strong hover:text-foreground sm:inline-flex xl:w-64"
        >
          <Search size={15} aria-hidden="true" />
          <span className="flex-1 text-left">Search</span>
          <kbd className="rounded-sm border border-line bg-surface px-1.5 py-0.5 font-mono text-label-sm text-muted">
            Ctrl K
          </kbd>
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="sm:hidden"
          leadingIcon={<Search size={16} />}
          aria-label="Open search"
          onClick={() => setSearchOpen(true)}
        />

        <Link
          to="/skills"
          aria-current={isSkills ? 'page' : undefined}
          className={buttonClassName({
            variant: isSkills ? 'secondary' : 'ghost',
            size: 'sm',
            className: 'gap-2',
          })}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span className="hidden md:inline">Skills</span>
        </Link>

        <Link
          to="/settings"
          aria-current={isSettings ? 'page' : undefined}
          aria-label="Settings"
          className={buttonClassName({
            variant: isSettings ? 'secondary' : 'ghost',
            size: 'icon',
          })}
        >
          <Settings size={16} aria-hidden="true" />
        </Link>

        <PreferencesMenu />
      </div>
    </header>
  );
}
