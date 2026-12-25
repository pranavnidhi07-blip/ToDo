"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppSectionError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App workspace error boundary:", error?.digest ?? error?.message);
  }, [error]);

  return (
    <div className="max-w-lg mx-auto my-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 text-center shadow-sm">
      <h1 className="text-xl font-bold">Unable to load this page</h1>
      <p className="text-sm text-[var(--text-muted)]">
        Please retry or sign in again. If the issue persists, verify your Supabase environment
        variables and database connection.
      </p>
      {error?.digest && (
        <p className="text-xs font-mono text-[var(--text-muted)]">Digest: {error.digest}</p>
      )}
      <a href="/api/health/setup" className="block text-sm font-semibold underline">Show what is wrong</a>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
        >
          Retry
        </button>
        <Link
          href="/dashboard"
          className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium min-h-[44px] inline-flex items-center"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
