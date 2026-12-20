'use client';

import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl py-12 space-y-4">
      <Alert variant="error" title="Unable to load dashboard">
        {error.message || 'An unexpected error occurred while loading your restaurant workspace.'}
      </Alert>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
