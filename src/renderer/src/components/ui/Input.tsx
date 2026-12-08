import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@renderer/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  leadingIcon?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    leadingIcon,
    className,
    containerClassName,
    id,
    'aria-describedby': describedBy,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint && !error ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedByIds = [describedBy, hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      {label ? (
        <label htmlFor={inputId} className="text-label-md text-foreground">
          {label}
        </label>
      ) : null}
      <div className="relative">
        {leadingIcon ? (
          <span
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted"
            aria-hidden="true"
          >
            {leadingIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-describedby={describedByIds}
          aria-invalid={error ? true : undefined}
          className={cn(
            'h-9 w-full rounded-btn border border-line bg-surface px-3 text-body-sm text-foreground shadow-card transition-colors duration-120 placeholder:text-muted hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted',
            leadingIcon ? 'pl-9' : null,
            error ? 'border-danger focus:border-danger focus:ring-danger' : null,
            className,
          )}
          {...props}
        />
      </div>
      {error ? (
        <p id={errorId} className="text-body-sm text-danger-strong">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-body-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
