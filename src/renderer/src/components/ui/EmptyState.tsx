import type { ReactNode } from 'react';
import { cn } from '@renderer/lib/cn';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded border border-line bg-surface px-6 py-12 text-center shadow-card',
        className,
      )}
    >
      {icon ? (
        <div className="mb-4 grid h-11 w-11 place-items-center rounded-full bg-surface-muted text-muted">
          {icon}
        </div>
      ) : null}
      <h2 className="text-headline-sm text-foreground">{title}</h2>
      {description ? <p className="mt-1 max-w-sm text-body-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
