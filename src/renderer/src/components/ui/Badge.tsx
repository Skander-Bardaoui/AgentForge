import type { HTMLAttributes } from 'react';
import { cn } from '@renderer/lib/cn';

export type BadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'border-line bg-surface-muted text-muted',
  accent: 'border-transparent bg-accent-tint text-accent-hover',
  success: 'border-transparent bg-success-tint text-success-strong',
  warning: 'border-transparent bg-warning-tint text-warning-strong',
  danger: 'border-transparent bg-danger-tint text-danger-strong',
};

export function Badge({
  variant = 'neutral',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-label-sm whitespace-nowrap',
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
