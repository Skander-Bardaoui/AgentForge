import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type { ThemeSource } from '@shared/types';
import { LANGUAGES } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { cn } from '@renderer/lib/cn';

const themeOptions: readonly { source: ThemeSource; label: string; icon: LucideIcon }[] = [
  { source: 'system', label: 'System', icon: Monitor },
  { source: 'light', label: 'Light', icon: Sun },
  { source: 'dark', label: 'Dark', icon: Moon },
];

export function PreferencesMenu() {
  const themeSource = useWorkspaceStore((state) => state.settings.themeSource);
  const language = useWorkspaceStore((state) => state.settings.language);
  const setThemeSource = useWorkspaceStore((state) => state.setThemeSource);
  const setLanguage = useWorkspaceStore((state) => state.setLanguage);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const currentTheme = themeOptions.find((option) => option.source === themeSource);
  const currentLanguage = LANGUAGES.find((option) => option.id === language);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Appearance and language"
        className="focus-ring inline-flex h-9 items-center gap-2 rounded-btn px-2.5 text-body-sm text-muted transition-colors duration-120 hover:bg-surface-muted hover:text-foreground"
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        <span className="hidden lg:inline">{currentTheme?.label ?? 'System'}</span>
        <span className="hidden text-label-sm text-muted xl:inline">
          {currentLanguage?.shortLabel ?? 'EN'}
        </span>
        <ChevronDown
          size={14}
          className={cn('transition-transform duration-120', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Appearance and language"
          className="absolute right-0 top-[calc(100%+8px)] z-40 w-64 animate-surface-in rounded border border-line bg-surface p-2 text-foreground shadow-overlay"
        >
          <p className="px-2 py-1.5 text-label-sm uppercase tracking-[0.08em] text-muted">
            Appearance
          </p>
          <div role="group" aria-label="Theme">
            {themeOptions.map((option) => {
              const Icon = option.icon;
              const selected = themeSource === option.source;

              return (
                <button
                  key={option.source}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    setThemeSource(option.source);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-btn px-2 py-2 text-left text-body-sm transition-colors duration-120 hover:bg-surface-muted',
                    selected ? 'text-foreground' : 'text-muted',
                  )}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="flex-1">{option.label}</span>
                  {selected ? <Check size={14} className="text-accent" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          <div className="my-2 border-t border-line" role="separator" />

          <p className="px-2 py-1.5 text-label-sm uppercase tracking-[0.08em] text-muted">
            Language
          </p>
          <div role="group" aria-label="Language">
            {LANGUAGES.map((option) => {
              const selected = language === option.id;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    setLanguage(option.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-btn px-2 py-2 text-left text-body-sm transition-colors duration-120 hover:bg-surface-muted',
                    selected ? 'text-foreground' : 'text-muted',
                  )}
                >
                  <span className="w-5 font-mono text-label-sm text-muted">
                    {option.shortLabel}
                  </span>
                  <span className="flex-1">{option.label}</span>
                  {selected ? <Check size={14} className="text-accent" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
