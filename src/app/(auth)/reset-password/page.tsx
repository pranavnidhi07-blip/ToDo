"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
        }
      );

      if (resetErr) {
        setError("Unable to process reset request right now. Please try again shortly.");
        return;
      }

      // Generic confirmation to avoid account enumeration (Sec 11.1)
      setSubmitted(true);
    } catch {
      setError("Unable to process reset request right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm space-y-6">
        <div className="space-y-2 text-center">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-xl">
            <CheckCircle2 className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>ToDo</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
          <p className="text-sm text-[var(--text-muted)]">
            We will send a time-limited reset link if an account exists for your email.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] px-4 py-3 text-sm font-medium"
          >
            {error}
          </div>
        )}

        {submitted ? (
          <div
            role="status"
            className="rounded-xl bg-[var(--success-bg)] text-[var(--success-fg)] px-4 py-3 text-sm font-medium"
          >
            If an account matches that email address, a password reset link has been sent.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-sm font-medium mb-1.5">
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                placeholder="you@example.com"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 disabled:opacity-60 transition min-h-[44px]"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{loading ? "Sending link..." : "Send Reset Link"}</span>
            </button>
          </form>
        )}

        <p className="text-center text-sm text-[var(--text-muted)]">
          <Link href="/login" className="font-semibold text-[var(--accent-primary)] hover:underline">
            Return to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
