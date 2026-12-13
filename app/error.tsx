'use client';

import { useEffect } from 'react';
import { Button } from '@/src/components/ui/button';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Vantage ATS] Route error boundary:', error);
  }, [error]);

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 text-center gap-4"
      style={{ background: 'linear-gradient(135deg, #0b0f17 0%, #111824 100%)' }}
    >
      <div className="max-w-md w-full rounded-2xl border border-[#222d40] bg-[#111824] p-6 space-y-3 shadow-2xl">
        <h2 className="text-lg font-semibold text-white">Unable to render this view</h2>
        <p className="text-xs text-[#94a3b8]">
          {error.message || 'An unexpected error occurred while loading Vantage ATS.'}
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button type="button" onClick={() => reset()} size="sm">
            Try again
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.href = '/welcome';
            }}
          >
            Go to Welcome
          </Button>
        </div>
      </div>
    </div>
  );
}
