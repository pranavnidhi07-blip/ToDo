import Link from "next/link";
import {
  CalendarCheck,
  CheckCircle2,
  Compass,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getOptionalUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const { user } = await getOptionalUser();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md sticky top-0 z-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] shadow-sm">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>ToDo</span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] shadow-sm hover:opacity-95 transition"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] shadow-sm hover:opacity-95 transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-20">
        <section className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-muted)] shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Plan once. Stay synchronized everywhere.</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            One connected system for tasks, timetables, routines &amp; academic progress.
          </h1>

          <p className="text-lg text-[var(--text-muted)] leading-relaxed">
            ToDo brings together your tasks, flexible schedules, study plans, and everyday routines
            while keeping Academic and General progress clearly separated—with you always in control.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href={user ? "/dashboard" : "/register"}
              className="inline-flex items-center justify-center rounded-xl bg-[var(--accent-primary)] px-6 py-3 text-base font-semibold text-[var(--accent-primary-contrast)] shadow-md hover:opacity-95 transition min-h-[44px]"
            >
              {user ? "Go to Dashboard" : "Create Free Account"}
            </Link>
            {!user && (
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-3 text-base font-semibold hover:bg-[var(--bg-elevated)] transition min-h-[44px]"
              >
                Sign In with Email
              </Link>
            )}
          </div>
        </section>

        <section
          aria-label="Core capabilities"
          className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <FeatureCard
            icon={<CalendarCheck className="h-5 w-5 text-indigo-500" aria-hidden="true" />}
            title="Linked Tasks & Timetable"
            description="Split large tasks into multiple scheduled sessions without duplicating records or losing history."
          />
          <FeatureCard
            icon={<GraduationCap className="h-5 w-5 text-indigo-600" aria-hidden="true" />}
            title="Academic & General Clarity"
            description="Combine your daily agenda on one Dashboard while keeping Academic and General metrics strictly separate."
          />
          <FeatureCard
            icon={<Compass className="h-5 w-5 text-teal-600" aria-hidden="true" />}
            title="Realistic Routines"
            description="Start from flexible lifestyle templates or craft your own schedule—nothing is saved until you confirm."
          />
          <FeatureCard
            icon={<ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />}
            title="Private by Default"
            description="Every record belongs strictly to your authenticated account with database-enforced Row Level Security."
          />
        </section>
      </main>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs space-y-3">
      <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-elevated)]">
        {icon}
      </div>
      <h2 className="font-semibold text-base">{title}</h2>
      <p className="text-sm text-[var(--text-muted)] leading-relaxed">{description}</p>
    </div>
  );
}
