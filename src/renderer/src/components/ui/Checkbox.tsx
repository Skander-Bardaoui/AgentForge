import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@renderer/lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
  containerClassName?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className, containerClassName, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-description` : undefined;

  return (
    <div className={cn('flex items-start gap-2.5', containerClassName)}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        aria-describedby={descriptionId}
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded-sm border-line accent-accent focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
        {...props}
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={inputId} className="cursor-pointer text-body-sm text-foreground">
          {label}
        </label>
        {description ? (
          <p id={descriptionId} className="text-body-sm text-muted">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
});
