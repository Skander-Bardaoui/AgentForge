import { Boxes } from 'lucide-react';
import { FRAMEWORK_LOGOS } from '@renderer/lib/framework-logos';
import { cn } from '@renderer/lib/cn';

type LogoSize = 'sm' | 'md';

interface FrameworkLogoProps {
  frameworkId: string;
  size?: LogoSize;
  selected?: boolean;
  className?: string;
}

const sizeClasses: Readonly<Record<LogoSize, string>> = {
  sm: 'h-9 w-9 rounded-lg',
  md: 'h-12 w-12 rounded-xl',
};

export function FrameworkLogo({
  frameworkId,
  size = 'md',
  selected = false,
  className,
}: FrameworkLogoProps) {
  const source = FRAMEWORK_LOGOS[frameworkId];

  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden',
        sizeClasses[size],
        selected
          ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface'
          : 'shadow-sm ring-1 ring-line',
        className,
      )}
    >
      {source ? (
        <img src={source} alt="" aria-hidden="true" draggable={false} className="h-full w-full" />
      ) : (
        <span className="grid h-full w-full place-items-center bg-surface-muted text-muted">
          <Boxes size={size === 'sm' ? 17 : 22} aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
