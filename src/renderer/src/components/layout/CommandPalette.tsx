import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Search } from 'lucide-react';
import {
  FRAMEWORKS,
  SETUP_STEPS,
  UTILITY_LINKS,
  type FrameworkOption,
} from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { cn } from '@renderer/lib/cn';
import { Badge, Input, Modal } from '@renderer/components/ui';

interface PaletteItem {
  key: string;
  label: string;
  description: string;
  path: string;
  group: 'Setup' | 'Workspace' | 'Framework';
  framework?: FrameworkOption;
}

const baseItems: readonly PaletteItem[] = [
  ...SETUP_STEPS.map((step) => ({
    key: `step-${step.id}`,
    label: `${step.index}. ${step.label}`,
    description: step.description,
    path: step.path,
    group: 'Setup' as const,
  })),
  ...UTILITY_LINKS.map((link) => ({
    key: `utility-${link.id}`,
    label: link.label,
    description: link.description,
    path: link.path,
    group: 'Workspace' as const,
  })),
  ...FRAMEWORKS.map((framework) => ({
    key: `framework-${framework.id}`,
    label: `${framework.name} ${framework.version}`,
    description: `${framework.language} · ${framework.description}`,
    path: '/environment',
    group: 'Framework' as const,
    framework,
  })),
];

interface CommandPaletteDialogProps {
  onClose: () => void;
}

function CommandPaletteDialog({ onClose }: CommandPaletteDialogProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const setSelectedFramework = useWorkspaceStore((state) => state.setSelectedFramework);
  const completeStep = useWorkspaceStore((state) => state.completeStep);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    if (!normalized) {
      return baseItems;
    }

    return baseItems.filter((item) =>
      `${item.label} ${item.description} ${item.group}`.toLowerCase().includes(normalized),
    );
  }, [query]);

  const runItem = (item: PaletteItem | undefined): void => {
    if (!item) {
      return;
    }

    onClose();

    if (item.framework) {
      setSelectedFramework(item.framework);
      completeStep('framework');
    }

    navigate(item.path);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (results.length === 0 ? 0 : (index + 1) % results.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) =>
        results.length === 0 ? 0 : (index - 1 + results.length) % results.length,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runItem(results[activeIndex]);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Search AgentForge"
      description="Jump to a setup step, framework, or workspace page."
      initialFocusRef={inputRef}
    >
      <Input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={handleKeyDown}
        leadingIcon={<Search size={15} />}
        placeholder="Search steps, frameworks, and settings"
        aria-label="Search"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={results.length > 0 ? `${listId}-option-${activeIndex}` : undefined}
      />

      <div
        id={listId}
        role="listbox"
        aria-label="Search results"
        className="mt-3 flex max-h-80 flex-col gap-1 overflow-y-auto"
      >
        {results.length === 0 ? (
          <p className="px-3 py-8 text-center text-body-sm text-muted">No matching results.</p>
        ) : (
          results.map((item, index) => {
            const active = index === activeIndex;

            return (
              <button
                key={item.key}
                id={`${listId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={active}
                tabIndex={-1}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => runItem(item)}
                className={cn(
                  'flex w-full items-start justify-between gap-3 rounded-btn px-3 py-2.5 text-left transition-colors duration-120',
                  active ? 'bg-accent-tint' : 'hover:bg-surface-muted',
                )}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body-sm font-medium text-foreground">{item.label}</span>
                  <span className="line-clamp-1 text-body-sm text-muted">{item.description}</span>
                </span>
                <Badge variant={active ? 'accent' : 'neutral'} className="mt-0.5 shrink-0">
                  {item.group}
                </Badge>
              </button>
            );
          })
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-label-md text-muted">
        <span className="flex items-center gap-1.5">
          <CornerDownLeft size={13} aria-hidden="true" />
          Enter to open
        </span>
        <span>Esc to close</span>
      </div>
    </Modal>
  );
}

export function CommandPalette() {
  const searchOpen = useWorkspaceStore((state) => state.searchOpen);
  const setSearchOpen = useWorkspaceStore((state) => state.setSearchOpen);

  if (!searchOpen) {
    return null;
  }

  return <CommandPaletteDialog onClose={() => setSearchOpen(false)} />;
}
