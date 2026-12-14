"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Compass,
  GraduationCap,
  Loader2,
  Moon,
  Sparkles,
  Sun,
} from "lucide-react";
import { AnimatedProgressBar } from "@/components/ui/StateViews";
import type { DisplayMode, VisualProfile } from "@/types/domain";

const TOTAL_STEPS = 8;

const INTEREST_OPTIONS = [
  "Coding & DSA",
  "Online Courses",
  "Personal Projects",
  "Exercise & Fitness",
  "Badminton & Sports",
  "Reading & Hobbies",
  "Errands & Home",
];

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

export function OnboardingWizard({
  initialDisplayName,
  initialTimezone,
  initialWeekStartsOn,
  initialMode,
  initialProfile,
  initialStep,
  initialDraft,
}: {
  initialDisplayName: string;
  initialTimezone: string;
  initialWeekStartsOn: number;
  initialMode: DisplayMode;
  initialProfile: VisualProfile;
  initialStep: number;
  initialDraft: Record<string, unknown>;
}) {
  const [step, setStep] = useState(Math.max(1, Math.min(TOTAL_STEPS, initialStep || 1)));
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [timezone, setTimezone] = useState(initialTimezone || "UTC");
  const [weekStartsOn, setWeekStartsOn] = useState(initialWeekStartsOn);
  const [visualProfile, setVisualProfile] = useState<VisualProfile>(initialProfile);
  const [displayMode, setDisplayMode] = useState<DisplayMode>(initialMode);

  // Step 4: Academic details
  const [subjectName, setSubjectName] = useState(
    (initialDraft.subjectName as string | undefined) ?? ""
  );
  const [moduleCount, setModuleCount] = useState(
    Number(initialDraft.moduleCount ?? 5)
  );

  // Step 5: Fixed commitments & sleep window
  const [sleepStart, setSleepStart] = useState(
    (initialDraft.sleepStart as string | undefined) ?? "23:00"
  );
  const [sleepEnd, setSleepEnd] = useState(
    (initialDraft.sleepEnd as string | undefined) ?? "07:00"
  );
  const [breakMinutes, setBreakMinutes] = useState(
    Number(initialDraft.breakMinutes ?? 10)
  );

  // Step 6: Personal interests
  const [interests, setInterests] = useState<string[]>(
    Array.isArray(initialDraft.interests) ? (initialDraft.interests as string[]) : []
  );

  // Step 7: Notification defaults
  const [notifAcademic, setNotifAcademic] = useState(true);
  const [notifGeneral, setNotifGeneral] = useState(true);
  const [notifExams, setNotifExams] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialTimezone || initialTimezone === "UTC") {
      try {
        const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (detected) setTimezone(detected);
      } catch {
        // Keep UTC fallback
      }
    }
  }, [initialTimezone]);

  useEffect(() => {
    document.documentElement.setAttribute("data-mode", displayMode);
    document.documentElement.setAttribute("data-profile", visualProfile);
  }, [displayMode, visualProfile]);

  async function persistProgress(nextStep: number, complete = false) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
          timezone,
          week_starts_on: weekStartsOn,
          display_mode: displayMode,
          visual_profile: visualProfile,
          onboarding_step: nextStep,
          onboarding_draft: {
            subjectName,
            moduleCount,
            sleepStart,
            sleepEnd,
            breakMinutes,
            interests,
          },
          academic_defaults: { default_module_count: moduleCount },
          scheduling_defaults: {
            sleep_start: sleepStart,
            sleep_end: sleepEnd,
            break_minutes: breakMinutes,
            daily_max_minutes: 360,
          },
          notification_defaults: {
            academic: notifAcademic,
            general: notifGeneral,
            tasks: true,
            exams: notifExams,
            events: true,
            daily_summaries: false,
          },
          ...(complete ? { onboarding_completed: true } : {}),
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error?.message ?? "Could not save onboarding progress.");
        return false;
      }

      if (complete && subjectName.trim()) {
        await fetch("/api/academic/subjects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: subjectName.trim(), difficulty: 3 }),
        }).catch(() => {});
      }

      return true;
    } catch {
      setError("Network error while saving onboarding.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleNext() {
    if (step < TOTAL_STEPS) {
      const next = step + 1;
      await persistProgress(next, false);
      setStep(next);
    } else {
      const ok = await persistProgress(TOTAL_STEPS, true);
      if (ok) window.location.assign("/dashboard");
    }
  }

  async function handleSkipAll() {
    const ok = await persistProgress(TOTAL_STEPS, true);
    if (ok) window.location.assign("/dashboard");
  }

  const tzOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  return (
    <div className="max-w-2xl mx-auto py-4 space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-primary)]">
            <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Guided Setup</span>
            </span>
            <span>
              Step {step} of {TOTAL_STEPS}
            </span>
          </div>
          <AnimatedProgressBar percent={(step / TOTAL_STEPS) * 100} />
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <img src="/illustrations/routine.svg" alt="" className="h-16 w-16" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight">Welcome to ToDo</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Let&apos;s tailor your productivity workspace in under a minute. Your progress is saved
              at every step, and every preference stays editable in Settings.
            </p>
            <div>
              <label htmlFor="onb-name" className="block text-sm font-medium mb-1">
                Display Name
              </label>
              <input
                id="onb-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How should ToDo greet you?"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="onb-tz" className="block text-sm font-medium mb-1">
                  Timezone
                </label>
                <select
                  id="onb-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm min-h-[44px]"
                >
                  {tzOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onb-week" className="block text-sm font-medium mb-1">
                  Week starts on
                </label>
                <select
                  id="onb-week"
                  value={weekStartsOn}
                  onChange={(e) => setWeekStartsOn(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value={1}>Monday</option>
                  <option value={0}>Sunday</option>
                  <option value={6}>Saturday</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold tracking-tight">Choose a visual profile</h1>
            <p className="text-sm text-[var(--text-muted)]">
              This is purely an aesthetic styling choice—independent of gender, permissions, or features.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  { id: "neutral", label: "Neutral", desc: "Balanced indigo & teal palette" },
                  { id: "feminine", label: "Feminine-inspired", desc: "Warm violet & rose highlights" },
                  { id: "masculine", label: "Masculine-inspired", desc: "Crisp sky & deep slate tones" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setVisualProfile(p.id)}
                  className={`text-left rounded-2xl border p-4 space-y-1 transition min-h-[44px] ${
                    visualProfile === p.id
                      ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] ring-2 ring-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <p className="font-semibold text-sm">{p.label}</p>
                  <p className="text-xs text-[var(--text-muted)]">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold tracking-tight">Choose Day Mode or Night Mode</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Try switching below—ToDo updates instantly without refreshing.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setDisplayMode("day")}
                className={`rounded-2xl border p-5 flex flex-col items-center gap-2 transition ${
                  displayMode === "day"
                    ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] ring-2 ring-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                }`}
              >
                <Sun className="h-6 w-6 text-amber-500" />
                <span className="font-semibold text-sm">Day Mode</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode("night")}
                className={`rounded-2xl border p-5 flex flex-col items-center gap-2 transition ${
                  displayMode === "night"
                    ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] ring-2 ring-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                }`}
              >
                <Moon className="h-6 w-6 text-indigo-400" />
                <span className="font-semibold text-sm">Night Mode</span>
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[var(--academic-fg)]">
              <GraduationCap className="h-6 w-6" />
              <h1 className="text-2xl font-bold tracking-tight">Academic setup (optional)</h1>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Add your first subject now or leave blank to configure later. Default is 5 modules per subject.
            </p>
            <div>
              <label htmlFor="onb-subj" className="block text-sm font-medium mb-1">
                First Subject Name
              </label>
              <input
                id="onb-subj"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="e.g., Data Structures & Algorithms"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="onb-mods" className="block text-sm font-medium mb-1">
                Default modules per new subject
              </label>
              <input
                id="onb-mods"
                type="number"
                min={1}
                max={12}
                value={moduleCount}
                onChange={(e) => setModuleCount(Number(e.target.value))}
                className="w-32 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[var(--accent-primary)]">
              <CalendarClock className="h-6 w-6" />
              <h1 className="text-2xl font-bold tracking-tight">Rest, sleep &amp; break protection</h1>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              ToDo protects your sleep window and inserts breaks so smart scheduling stays realistic.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="onb-sleep-start" className="block text-xs font-medium mb-1">
                  Sleep starts
                </label>
                <input
                  id="onb-sleep-start"
                  type="time"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="onb-sleep-end" className="block text-xs font-medium mb-1">
                  Wake-up time
                </label>
                <input
                  id="onb-sleep-end"
                  type="time"
                  value={sleepEnd}
                  onChange={(e) => setSleepEnd(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="onb-break" className="block text-xs font-medium mb-1">
                  Break buffer (min)
                </label>
                <input
                  id="onb-break"
                  type="number"
                  min={0}
                  max={60}
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[var(--general-fg)]">
              <Compass className="h-6 w-6" />
              <h1 className="text-2xl font-bold tracking-tight">Personal activities &amp; interests</h1>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Pick areas you want to track in your General section (optional).
            </p>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((item) => {
                const selected = interests.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      setInterests((prev) =>
                        prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
                      )
                    }
                    className={`rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[40px] transition ${
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[var(--accent-primary)]">
              <Bell className="h-6 w-6" />
              <h1 className="text-2xl font-bold tracking-tight">Notification &amp; reminder preferences</h1>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Choose which categories send reminders. Browser Web Push can be enabled in Reminders anytime.
            </p>
            <div className="space-y-3">
              <label className="flex items-center gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifAcademic}
                  onChange={(e) => setNotifAcademic(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Academic study sessions &amp; deadlines</span>
              </label>
              <label className="flex items-center gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifGeneral}
                  onChange={(e) => setNotifGeneral(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>General tasks, routines &amp; skills</span>
              </label>
              <label className="flex items-center gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifExams}
                  onChange={(e) => setNotifExams(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Upcoming exam &amp; revision alerts</span>
              </label>
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[var(--success-fg)]">
              <CheckCircle2 className="h-6 w-6" />
              <h1 className="text-2xl font-bold tracking-tight">Your personalized dashboard preview</h1>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 space-y-3 text-sm">
              <p>
                <strong>Greeting:</strong> Hello{displayName ? `, ${displayName}` : ""}! ({timezone})
              </p>
              <p>
                <strong>Appearance:</strong> <span className="capitalize">{displayMode}</span> mode ·{" "}
                <span className="capitalize">{visualProfile}</span> visual profile
              </p>
              <p>
                <strong>Sleep &amp; Breaks:</strong> {sleepStart} – {sleepEnd} · {breakMinutes} min breaks
              </p>
              {subjectName.trim() && (
                <p>
                  <strong>First Subject Ready:</strong> {subjectName} ({moduleCount} default modules)
                </p>
              )}
              {interests.length > 0 && (
                <p>
                  <strong>Selected Interests:</strong> {interests.join(", ")}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)] min-h-[44px]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSkipAll}
              className="rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:underline min-h-[44px]"
            >
              Skip to Dashboard
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleNext}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 active:scale-[0.99] disabled:opacity-60 transition min-h-[44px]"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{step === TOTAL_STEPS ? "Launch Dashboard" : "Continue"}</span>
            {step < TOTAL_STEPS && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
