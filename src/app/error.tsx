"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error boundary caught:", error?.digest ?? error?.message);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 text-center shadow-sm">
        <h1 className="text-xl font-bold">Something went wrong</h1>
        <p className="text-sm text-[var(--text-muted)]">
          We hit a temporary server error while loading your workspace.
        </p>
        {error?.digest && (
          <p className="text-xs font-mono text-[var(--text-muted)]">Reference: {error.digest}</p>
        )}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
          >
            Try Again
          </button>
          <Link
            href="/login"
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium min-h-[44px] inline-flex items-center"
          >
            Sign In Again
          </Link>
        </div>
      </div>
    </div>
  );
}
