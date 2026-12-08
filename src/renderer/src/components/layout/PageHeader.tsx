import type { ReactNode } from 'react';
import { cn } from '@renderer/lib/cn';

export interface PageHeaderProps {
  title: string;
  description: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn('flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between', className)}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow ? (
          <p className="text-label-sm uppercase tracking-[0.08em] text-muted">{eyebrow}</p>
        ) : null}
        <h1 className="text-headline-lg text-foreground">{title}</h1>
        <p className="max-w-2xl text-body-md text-muted">{description}</p>
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2 self-start">{actions}</div>
      ) : null}
    </div>
  );
}
