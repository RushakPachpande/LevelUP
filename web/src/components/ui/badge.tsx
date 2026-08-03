import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export function Badge({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'success' | 'warn' | 'danger';
}) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium',
        tone === 'default' && 'bg-black/5 text-muted',
        tone === 'success' && 'bg-brand-100 text-brand-700',
        tone === 'warn' && 'bg-amber-100 text-warn',
        tone === 'danger' && 'bg-red-100 text-danger',
      )}
    >
      {children}
    </span>
  );
}
