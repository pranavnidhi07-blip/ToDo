"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import type { DisplayMode, VisualProfile } from "@/types/domain";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
];

export default function OnboardingPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [weekStartsOn, setWeekStartsOn] = useState(1);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("day");
  const [visualProfile, setVisualProfile] = useState<VisualProfile>("neutral");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setTimezone(detected);
    } catch {
      // Keep UTC fallback
    }
  }, []);

  async function saveOnboarding(skipOptional: boolean, nextRoute = "/dashboard") {
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
          timezone,
          week_starts_on: weekStartsOn,
          display_mode: displayMode,
          visual_profile: skipOptional ? "neutral" : visualProfile,
          onboarding_completed: true,
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error?.message ?? "Could not save onboarding settings.");
        return;
      }

      document.documentElement.setAttribute("data-mode", displayMode);
      document.documentElement.setAttribute(
        "data-profile",
        skipOptional ? "neutral" : visualProfile
      );
      router.push(nextRoute);
      router.refresh();
    } catch {
      setError("Network error while saving onboarding.");
    } finally {
      setSaving(false);
    }
  }

  const tzOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  return (
    <div className="max-w-2xl mx-auto py-4 space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Welcome Setup</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Personalize your workspace</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Set your timezone, calendar start day, and display preferences. All choices are optional
            and editable anytime in Settings.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm">
            {error}
          </div>
        )}

        <div className="space-y-5">
          <div>
            <label htmlFor="onb-name" className="block text-sm font-medium mb-1.5">
              Display name (optional)
            </label>
            <input
              id="onb-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="onb-tz" className="block text-sm font-medium mb-1.5">
                Timezone (IANA)
              </label>
              <select
                id="onb-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="onb-week" className="block text-sm font-medium mb-1.5">
                Preferred week start
              </label>
              <select
                id="onb-week"
                value={weekStartsOn}
                onChange={(e) => setWeekStartsOn(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
                <option value={6}>Saturday</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium mb-2">Display mode</span>
            <div className="grid grid-cols-2 gap-3">
              {(["day", "night"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDisplayMode(m)}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold capitalize min-h-[44px] transition ${
                    displayMode === m
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {m} mode
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium mb-1">
              Optional visual style profile
            </span>
            <p className="text-xs text-[var(--text-muted)] mb-2">
              Purely an aesthetic preference—never restricts activities or infers personal identity.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { id: "neutral", label: "Neutral / Default" },
                  { id: "feminine", label: "Feminine-inspired" },
                  { id: "masculine", label: "Masculine-inspired" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setVisualProfile(p.id)}
                  className={`rounded-xl border px-3.5 py-3 text-sm font-medium min-h-[44px] transition ${
                    visualProfile === p.id
                      ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] ring-2 ring-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveOnboarding(true, "/dashboard")}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)] min-h-[44px]"
          >
            Skip optional setup
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => saveOnboarding(false, "/routines")}
              className="rounded-xl border border-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-elevated)] min-h-[44px]"
            >
              Preview Starter Routines &rarr;
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => saveOnboarding(false, "/dashboard")}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 disabled:opacity-60 min-h-[44px]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Save &amp; Continue</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
