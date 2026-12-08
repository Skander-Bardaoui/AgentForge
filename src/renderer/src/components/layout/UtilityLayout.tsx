import type { ReactNode } from 'react';
import { AppHeader } from './AppHeader';

interface UtilityLayoutProps {
  children: ReactNode;
}

export function UtilityLayout({ children }: UtilityLayoutProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <AppHeader />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto flex w-full max-w-content flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}
