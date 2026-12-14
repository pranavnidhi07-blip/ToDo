"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, KeyRound, Loader2, Save, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DisplayMode, Gender, Profile, UserPreferences, VisualProfile } from "@/types/domain";

const RETENTION_CHOICES = [
  { value: "never", label: "Never (keep forever)" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
];

export function SettingsForm({
  profile,
  preferences,
  userEmail = "",
}: {
  profile: Profile | null;
  preferences: UserPreferences | null;
  userEmail?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  // Account & Profile
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [gender, setGender] = useState<Gender | "">(profile?.gender ?? "");
  const [timezone, setTimezone] = useState(profile?.timezone ?? "UTC");
  const [weekStartsOn, setWeekStartsOn] = useState(profile?.week_starts_on ?? 1);
  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Appearance & Accessibility
  const [displayMode, setDisplayMode] = useState<DisplayMode>(
    preferences?.display_mode ?? "day"
  );
  const [visualProfile, setVisualProfile] = useState<VisualProfile>(
    preferences?.visual_profile ?? "neutral"
  );
  const [reducedMotion, setReducedMotion] = useState(
    preferences?.accessibility_settings?.reduced_motion ?? false
  );
  const [highContrast, setHighContrast] = useState(
    preferences?.accessibility_settings?.high_contrast ?? false
  );

  // Academic & Scheduling Defaults (Sec 16)
  const [defaultModuleCount, setDefaultModuleCount] = useState(
    preferences?.academic_defaults?.default_module_count ?? 5
  );
  const [sleepStart, setSleepStart] = useState(
    preferences?.scheduling_defaults?.sleep_start ?? "23:00"
  );
  const [sleepEnd, setSleepEnd] = useState(
    preferences?.scheduling_defaults?.sleep_end ?? "07:00"
  );
  const [breakMinutes, setBreakMinutes] = useState(
    preferences?.scheduling_defaults?.break_minutes ?? 10
  );
  const [dailyMaxMinutes, setDailyMaxMinutes] = useState(
    preferences?.scheduling_defaults?.daily_max_minutes ?? 360
  );

  // Notification Preferences
  const [notifAcademic, setNotifAcademic] = useState(
    preferences?.notification_defaults?.academic ?? true
  );
  const [notifGeneral, setNotifGeneral] = useState(
    preferences?.notification_defaults?.general ?? true
  );
  const [notifExams, setNotifExams] = useState(
    preferences?.notification_defaults?.exams ?? true
  );

  // Retention rules
  const initialRet = preferences?.retention_rules ?? {};
  const [retTasks, setRetTasks] = useState(initialRet.tasks ?? "never");
  const [retEvents, setRetEvents] = useState(initialRet.events ?? "never");
  const [retReminders, setRetReminders] = useState(initialRet.reminders ?? "never");
  const [previewResult, setPreviewResult] = useState<{
    eligible_tasks: number;
    eligible_events: number;
    eligible_reminders: number;
  } | null>(null);

  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live instant theme preview without page refresh (Sec 2.1)
  function handleDisplayModeChange(next: DisplayMode) {
    setDisplayMode(next);
    document.documentElement.setAttribute("data-mode", next);
  }

  function handleVisualProfileChange(next: VisualProfile) {
    setVisualProfile(next);
    document.documentElement.setAttribute("data-profile", next);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim(),
          gender: gender === "male" || gender === "female" ? gender : null,
          timezone,
          week_starts_on: weekStartsOn,
          display_mode: displayMode,
          visual_profile: visualProfile,
          accessibility_settings: {
            reduced_motion: reducedMotion,
            high_contrast: highContrast,
          },
          academic_defaults: {
            default_module_count: defaultModuleCount,
          },
          scheduling_defaults: {
            sleep_start: sleepStart,
            sleep_end: sleepEnd,
            break_minutes: breakMinutes,
            daily_max_minutes: dailyMaxMinutes,
          },
          notification_defaults: {
            academic: notifAcademic,
            general: notifGeneral,
            tasks: true,
            exams: notifExams,
            events: true,
            daily_summaries: false,
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(json?.error?.message ?? "Failed to update settings.");
        return;
      }
      document.documentElement.setAttribute("data-mode", displayMode);
      document.documentElement.setAttribute("data-profile", visualProfile);
      document.documentElement.setAttribute("data-reduced-motion", String(reducedMotion));
      document.documentElement.setAttribute("data-high-contrast", String(highContrast));
      setStatusMsg("All preferences saved and synced.");
      showToast({ message: "Settings saved." });
      router.refresh();
    } catch {
      setErrorMsg("Network error saving settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordChange() {
    setErrorMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg("New password must be at least 8 characters.");
      return;
    }
    setUpdatingPassword(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setNewPassword("");
      showToast({ message: "Password updated successfully." });
    } finally {
      setUpdatingPassword(false);
    }
  }

  async function previewOrRunRetention(runCleanupNow: boolean) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (
      runCleanupNow &&
      !window.confirm(
        "Permanent cleanup cannot be undone. Active recurring templates, future events, and open tasks are never deleted. Proceed?"
      )
    ) {
      return;
    }

    const res = await fetch("/api/retention", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        retention_rules: {
          tasks: retTasks,
          study_sessions: retEvents,
          events: retEvents,
          reminders: retReminders,
          academic_history: retTasks,
          general_history: retTasks,
        },
        run_cleanup_now: runCleanupNow,
      }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setErrorMsg(json?.error?.message ?? "Could not update retention policy.");
      return;
    }

    const result = json.data.result;
    setPreviewResult(result);
    setStatusMsg(
      runCleanupNow
        ? `Cleanup complete: removed ${result.eligible_tasks} tasks, ${result.eligible_events} past events, ${result.eligible_reminders} reminders.`
        : "Retention rules saved with dry-run preview updated below."
    );
  }

  async function handleDeleteAccount() {
    setErrorMsg(null);
    if (deleteConfirmText !== "DELETE MY ACCOUNT") {
      setErrorMsg('Type "DELETE MY ACCOUNT" exactly to confirm permanent deletion.');
      return;
    }

    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm_phrase: "DELETE MY ACCOUNT" }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setErrorMsg(json?.error?.message ?? "Could not delete account.");
      return;
    }
    window.location.href = "/";
  }

  return (
    <div className="space-y-8 max-w-2xl">
      {statusMsg && (
        <div role="status" className="rounded-xl bg-[var(--success-bg)] text-[var(--success-fg)] p-3.5 text-sm font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3.5 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Account & Profile */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-semibold">Account &amp; Profile</h2>
          {userEmail && (
            <p className="text-xs text-[var(--text-muted)]">
              Signed in email: <strong className="text-[var(--text-primary)]">{userEmail}</strong>
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-name" className="block text-sm font-medium mb-1">
                Full / Display Name
              </label>
              <input
                id="set-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="set-gender" className="block text-sm font-medium mb-1">
                Gender
              </label>
              <select
                id="set-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender | "")}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-tz" className="block text-sm font-medium mb-1">
                IANA Timezone
              </label>
              <input
                id="set-tz"
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Asia/Kolkata"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="set-week" className="block text-sm font-medium mb-1">
                Week starts on
              </label>
              <select
                id="set-week"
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
        </section>

        {/* 2. Appearance */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-semibold">Appearance</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-mode" className="block text-sm font-medium mb-1">
                Display mode
              </label>
              <select
                id="set-mode"
                value={displayMode}
                onChange={(e) => handleDisplayModeChange(e.target.value as DisplayMode)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="day">Day Mode</option>
                <option value="night">Night Mode</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-profile" className="block text-sm font-medium mb-1">
                Visual profile
              </label>
              <select
                id="set-profile"
                value={visualProfile}
                onChange={(e) => handleVisualProfileChange(e.target.value as VisualProfile)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="neutral">Neutral / Default</option>
                <option value="feminine">Feminine-inspired</option>
                <option value="masculine">Masculine-inspired</option>
              </select>
            </div>
          </div>
        </section>

        {/* 3. Academic & Scheduling Defaults */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-semibold">Academic &amp; Scheduling Defaults</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-mod-cnt" className="block text-xs font-medium mb-1">
                Default modules per new subject
              </label>
              <input
                id="set-mod-cnt"
                type="number"
                min={1}
                max={15}
                value={defaultModuleCount}
                onChange={(e) => setDefaultModuleCount(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="set-daily-max" className="block text-xs font-medium mb-1">
                Daily maximum study/work cap (min)
              </label>
              <input
                id="set-daily-max"
                type="number"
                min={30}
                max={960}
                value={dailyMaxMinutes}
                onChange={(e) => setDailyMaxMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="set-sleep-start" className="block text-xs font-medium mb-1">
                Protected sleep starts
              </label>
              <input
                id="set-sleep-start"
                type="time"
                value={sleepStart}
                onChange={(e) => setSleepStart(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="set-sleep-end" className="block text-xs font-medium mb-1">
                Wake-up time
              </label>
              <input
                id="set-sleep-end"
                type="time"
                value={sleepEnd}
                onChange={(e) => setSleepEnd(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="set-break" className="block text-xs font-medium mb-1">
                Break buffer between sessions (min)
              </label>
              <input
                id="set-break"
                type="number"
                min={0}
                max={120}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
          </div>
        </section>

        {/* 4. Notifications & Accessibility */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-semibold">Notifications &amp; Accessibility</h2>
          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifAcademic}
                onChange={(e) => setNotifAcademic(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Academic reminders</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifGeneral}
                onChange={(e) => setNotifGeneral(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>General activity &amp; routine reminders</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifExams}
                onChange={(e) => setNotifExams(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Exam preparation &amp; revision alerts</span>
            </label>
            <hr className="border-[var(--border-subtle)]" />
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Reduce interface motion and animations</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={highContrast}
                onChange={(e) => setHighContrast(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Prefer high-contrast borders and labels</span>
            </label>
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 disabled:opacity-60 min-h-[44px]"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>Save All Preferences</span>
        </button>
      </form>

      {/* Password Management */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Update Password</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="New password"
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 characters)"
            className="flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm min-h-[44px]"
          />
          <button
            type="button"
            disabled={updatingPassword}
            onClick={handlePasswordChange}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold hover:bg-[var(--bg-elevated)] min-h-[44px]"
          >
            {updatingPassword ? "Updating..." : "Change Password"}
          </button>
        </div>
      </section>

      {/* Data Export */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3">
        <h2 className="text-lg font-semibold">Data Export</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Download your tasks, schedule entries, academic subjects, projects, reminders, and preferences.
        </p>
        <div className="flex flex-wrap gap-3">
          <a
            href="/api/export?format=json"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] min-h-[44px]"
          >
            <Download className="h-4 w-4" />
            <span>Export JSON</span>
          </a>
          <a
            href="/api/export?format=csv"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] min-h-[44px]"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </a>
        </div>
      </section>

      {/* History Retention Config */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">History Retention</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Measured from completion/end date. Active recurring templates, future events, and open tasks are never deleted.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="ret-tasks" className="block text-xs font-medium mb-1">
              Completed Tasks
            </label>
            <select
              id="ret-tasks"
              value={retTasks}
              onChange={(e) => setRetTasks(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
            >
              {RETENTION_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ret-events" className="block text-xs font-medium mb-1">
              Past Events &amp; Sessions
            </label>
            <select
              id="ret-events"
              value={retEvents}
              onChange={(e) => setRetEvents(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
            >
              {RETENTION_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ret-rem" className="block text-xs font-medium mb-1">
              Sent Reminders
            </label>
            <select
              id="ret-rem"
              value={retReminders}
              onChange={(e) => setRetReminders(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
            >
              {RETENTION_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {previewResult && (
          <p className="text-xs rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[var(--text-muted)]">
            Eligible for cleanup: <strong>{previewResult.eligible_tasks}</strong> tasks,{" "}
            <strong>{previewResult.eligible_events}</strong> past events,{" "}
            <strong>{previewResult.eligible_reminders}</strong> reminders.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => previewOrRunRetention(false)}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] min-h-[44px]"
          >
            Save &amp; Preview Cleanup Count
          </button>
          <button
            type="button"
            onClick={() => previewOrRunRetention(true)}
            className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] px-4 py-2 text-sm font-semibold min-h-[44px]"
          >
            Run Permanent Cleanup Now
          </button>
        </div>
      </section>

      {/* Account Deletion */}
      <section className="rounded-2xl border border-[var(--danger-fg)]/30 bg-[var(--bg-surface)] p-6 space-y-3">
        <h2 className="text-lg font-semibold text-[var(--danger-fg)]">Delete Account</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Permanently delete your account and all private tasks, schedules, and history. Type{" "}
          <code>DELETE MY ACCOUNT</code> to confirm.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="Account deletion confirmation phrase"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE MY ACCOUNT"
            className="flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm min-h-[44px]"
          />
          <button
            type="button"
            onClick={handleDeleteAccount}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] px-4 py-2 text-sm font-semibold min-h-[44px]"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete Account</span>
          </button>
        </div>
      </section>
    </div>
  );
}
