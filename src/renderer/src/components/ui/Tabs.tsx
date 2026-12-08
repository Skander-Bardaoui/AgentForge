import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@renderer/lib/cn';

export type TabsVariant = 'segmented' | 'underline';

export interface TabItem<T extends string = string> {
  value: T;
  label: string;
  badge?: ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: readonly TabItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  ariaLabel: string;
  variant?: TabsVariant;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onValueChange,
  ariaLabel,
  variant = 'segmented',
  className,
}: TabsProps<T>) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const tabs = Array.from(
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        '[role="tab"]:not([disabled])',
      ) ?? [],
    );

    if (tabs.length === 0) {
      return;
    }

    const currentIndex = tabs.indexOf(event.currentTarget);
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (currentIndex + 1) % tabs.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex];

    if (!nextTab) {
      return;
    }

    nextTab.focus();
    const nextValue = nextTab.dataset['value'];

    if (nextValue) {
      onValueChange(nextValue as T);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        variant === 'segmented'
          ? 'inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-btn border border-line bg-surface-muted p-0.5'
          : 'flex items-center gap-5 border-b border-line',
        className,
      )}
    >
      {items.map((item) => {
        const selected = item.value === value;

        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={item.disabled}
            data-value={item.value}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(item.value)}
            onKeyDown={handleKeyDown}
            className={cn(
              'focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium transition-colors duration-120 disabled:pointer-events-none disabled:opacity-50',
              variant === 'segmented'
                ? 'h-7 rounded-sm px-3 text-label-md'
                : '-mb-px border-b-2 px-1 py-2.5 text-body-sm',
              variant === 'segmented' && selected
                ? 'bg-surface text-foreground shadow-card'
                : variant === 'segmented'
                  ? 'text-muted hover:text-foreground'
                  : selected
                    ? 'border-accent text-foreground'
                    : 'border-transparent text-muted hover:text-foreground',
            )}
          >
            {item.label}
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}
