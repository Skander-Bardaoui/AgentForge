import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@renderer/lib/cn';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastProps {
  title: string;
  description?: string;
  tone?: ToastTone;
  action?: ReactNode;
  onClose?: () => void;
  className?: string;
}

const toneIcon = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
} as const;

const toneStyles: Record<ToastTone, { border: string; icon: string }> = {
  info: { border: 'border-l-accent', icon: 'text-accent' },
  success: { border: 'border-l-success', icon: 'text-success' },
  warning: { border: 'border-l-warning', icon: 'text-warning' },
  danger: { border: 'border-l-danger', icon: 'text-danger' },
};

export function Toast({
  title,
  description,
  tone = 'info',
  action,
  onClose,
  className,
}: ToastProps) {
  const Icon = toneIcon[tone];
  const styles = toneStyles[tone];

  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      aria-live={tone === 'danger' || tone === 'warning' ? 'assertive' : 'polite'}
      className={cn(
        'fixed bottom-6 right-6 z-50 flex w-80 max-w-[calc(100vw-3rem)] animate-toast-in items-start gap-3 rounded border border-l-4 border-line bg-surface p-4 text-foreground shadow-overlay',
        styles.border,
        className,
      )}
    >
      <Icon size={18} className={cn('mt-0.5 shrink-0', styles.icon)} aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body-sm font-medium text-foreground">{title}</p>
        {description ? <p className="text-body-sm text-muted">{description}</p> : null}
        {action ? <div className="mt-1">{action}</div> : null}
      </div>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="focus-ring -m-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-btn text-muted transition-colors duration-120 hover:bg-surface-muted hover:text-foreground"
        >
          <X size={14} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
