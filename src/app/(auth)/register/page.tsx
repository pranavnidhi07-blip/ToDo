"use client";

import { GenderSync } from "@/components/premium/Premium";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!gender) {
      setError("Please select Male or Female to continue.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = window.location.origin;
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
          data: {
            display_name: fullName.trim(),
            gender,
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        window.location.assign("/onboarding");
        return;
      }

      setMessage(
        "Account created! Check your email inbox for a verification link to start onboarding."
      );
    } catch {
      setError("Unable to register right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-500/15 blur-3xl animate-pulse"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-teal-500/15 blur-3xl animate-pulse"
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-8 shadow-md space-y-6">
        <div className="space-y-2 text-center">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-xl">
            <CheckCircle2 className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>ToDo</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Organize academic, work, and everyday routines in one place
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

        {message && (
          <div
            role="status"
            className="rounded-xl bg-[var(--success-bg)] text-[var(--success-fg)] px-4 py-3 text-sm font-medium"
          >
            {message}
          </div>
        )}

        {/* Exact field order per UI/UX Spec 3.1: Full Name, Email Address, Password, Confirm Password, Gender, Create Account */}
        <GenderSync gender={gender} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium mb-1.5">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px] transition focus:border-[var(--accent-primary)]"
              placeholder="Enter your full name"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium mb-1.5">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px] transition focus:border-[var(--accent-primary)]"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 pr-11 text-sm min-h-[44px] transition focus:border-[var(--accent-primary)]"
                placeholder="Minimum 8 characters"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-sm font-medium mb-1.5">
              Confirm Password
            </label>
            <input
              id="reg-confirm"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px] transition focus:border-[var(--accent-primary)]"
              placeholder="Re-enter your password"
            />
          </div>

          <fieldset>
            <legend className="block text-sm font-medium mb-2">Select Gender</legend>
            <div className="grid grid-cols-2 gap-3.5">
              {(
                [
                  {
                    id: "male",
                    label: "Male",
                    sub: "Personal profile",
                    badgeBg: "from-sky-500 to-indigo-600",
                    ring: "border-sky-500 bg-sky-500/10 ring-2 ring-sky-500/40",
                    symbol: "♂",
                  },
                  {
                    id: "female",
                    label: "Female",
                    sub: "Personal profile",
                    badgeBg: "from-rose-500 to-purple-600",
                    ring: "border-rose-500 bg-rose-500/10 ring-2 ring-rose-500/40",
                    symbol: "♀",
                  },
                ] as const
              ).map((option) => {
                const selected = gender === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setGender(option.id)}
                    className={`group relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition duration-200 hover:-translate-y-0.5 active:scale-[0.98] min-h-[64px] ${
                      selected
                        ? `${option.ring} shadow-sm`
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${option.badgeBg} text-white text-lg font-bold shadow-xs transition-transform group-hover:scale-105`}
                    >
                      {option.symbol}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm">{option.label}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{option.sub}</p>
                    </div>
                    {selected && (
                      <CheckCircle2
                        className="h-4 w-4 text-[var(--accent-primary)] absolute top-2.5 right-2.5"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 active:scale-[0.99] disabled:opacity-60 transition duration-150 min-h-[44px]"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{loading ? "Creating account..." : "Create Account"}</span>
          </button>
        </form>

        <p className="text-center text-sm text-[var(--text-muted)]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[var(--accent-primary)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
