import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { RetryBlock } from './data-table';

export function QueryState({
  isLoading,
  isError,
  error,
  isEmpty,
  onRetry,
  loading,
  empty,
  children,
}: {
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  loading?: ReactNode;
  empty?: ReactNode;
  children: ReactNode;
}) {
  if (isLoading) {
    return (
      loading ?? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading…
        </div>
      )
    );
  }
  if (isError) {
    return (
      <RetryBlock
        message={error instanceof Error ? error.message : undefined}
        onRetry={onRetry ?? (() => window.location.reload())}
      />
    );
  }
  if (isEmpty) return <>{empty}</>;
  return <>{children}</>;
}
