"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Save, Trash2 } from "lucide-react";
import type { DisplayMode, Profile, UserPreferences, VisualProfile } from "@/types/domain";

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
}: {
  profile: Profile | null;
  preferences: UserPreferences | null;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [timezone, setTimezone] = useState(profile?.timezone ?? "UTC");
  const [weekStartsOn, setWeekStartsOn] = useState(profile?.week_starts_on ?? 1);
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

  // Retention rules (default Never per SDD 14.3)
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
          timezone,
          week_starts_on: weekStartsOn,
          display_mode: displayMode,
          visual_profile: visualProfile,
          accessibility_settings: {
            reduced_motion: reducedMotion,
            high_contrast: highContrast,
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
      setStatusMsg("Settings saved and synced across sessions.");
      router.refresh();
    } catch {
      setErrorMsg("Network error saving settings.");
    } finally {
      setSaving(false);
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
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-semibold">Profile &amp; Timezone</h2>
          <div>
            <label htmlFor="set-name" className="block text-sm font-medium mb-1">
              Display name
            </label>
            <input
              id="set-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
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

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-semibold">Appearance &amp; Accessibility</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-mode" className="block text-sm font-medium mb-1">
                Display mode
              </label>
              <select
                id="set-mode"
                value={displayMode}
                onChange={(e) => setDisplayMode(e.target.value as DisplayMode)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="day">Day</option>
                <option value="night">Night</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-profile" className="block text-sm font-medium mb-1">
                Visual profile
              </label>
              <select
                id="set-profile"
                value={visualProfile}
                onChange={(e) => setVisualProfile(e.target.value as VisualProfile)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="neutral">Neutral / Default</option>
                <option value="feminine">Feminine-inspired</option>
                <option value="masculine">Masculine-inspired</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Reduce interface motion and animations</span>
            </label>
            <label className="flex items-center gap-3 text-sm cursor-pointer">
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
          <span>Save Preferences</span>
        </button>
      </form>

      {/* Data Export (Sec 14.3) */}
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

      {/* History Retention Config (Sec 14.3, AC-13) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">History Retention</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Measured from completion/end date, never creation date. Active recurring templates, future events, and open tasks are never deleted.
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

      {/* Account Deletion (Sec 11.3) */}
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
