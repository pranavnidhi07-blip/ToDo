"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Edit3, Loader2, Plus, Trash2 } from "lucide-react";
import { DomainBadge } from "@/components/ui/DomainBadges";
import type { Domain, ScheduleEntryRecord, ScheduleKind } from "@/types/domain";

type ViewMode = "day" | "week" | "month" | "agenda";

export function ScheduleWorkspace({
  initialEntries,
  timezone,
  defaultView = "week",
  pageTitle = "Calendar",
  openComposerInitially,
}: {
  initialEntries: ScheduleEntryRecord[];
  timezone: string;
  defaultView?: ViewMode;
  pageTitle?: string;
  openComposerInitially?: boolean;
}) {
  const router = useRouter();
  const [entries, setEntries] = useState<ScheduleEntryRecord[]>(initialEntries);
  const [view, setView] = useState<ViewMode>(defaultView);
  const [domainFilter, setDomainFilter] = useState<"all" | Domain>("all");
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Composer state
  const [showForm, setShowForm] = useState(Boolean(openComposerInitially));
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<Domain>("general");
  const [kind, setKind] = useState<ScheduleKind>("event");
  const [startsAtLocal, setStartsAtLocal] = useState("");
  const [endsAtLocal, setEndsAtLocal] = useState("");
  const [createTask, setCreateTask] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [overlapConflict, setOverlapConflict] = useState(false);

  // Reschedule modal state (TASK-09: never silently change task due_at)
  const [editingEntry, setEditingEntry] = useState<ScheduleEntryRecord | null>(null);
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [alsoUpdateDueAt, setAlsoUpdateDueAt] = useState(false);
  const [editDueAt, setEditDueAt] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  async function refreshEntries() {
    const res = await fetch("/api/schedule-entries");
    if (res.ok) {
      const json = await res.json();
      setEntries(json.data.items ?? []);
    }
    router.refresh();
  }

  async function handleCreate(allowOverlap = false) {
    setErrorMsg(null);
    setOverlapConflict(false);
    setSubmitting(true);
    try {
      const res = await fetch("/api/schedule-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          domain,
          kind,
          starts_at: new Date(startsAtLocal).toISOString(),
          ends_at: new Date(endsAtLocal).toISOString(),
          timezone,
          create_task: createTask,
          allow_overlap: allowOverlap,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 409) {
        setOverlapConflict(true);
        setErrorMsg(json?.error?.message ?? "Schedule overlap detected.");
        return;
      }
      if (!res.ok) {
        setErrorMsg(json?.error?.message ?? "Failed to create schedule entry.");
        return;
      }
      setTitle("");
      setStartsAtLocal("");
      setEndsAtLocal("");
      setCreateTask(false);
      setShowForm(false);
      await refreshEntries();
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(entry: ScheduleEntryRecord) {
    setEditingEntry(entry);
    setEditStart(toLocalInput(entry.starts_at));
    setEditEnd(toLocalInput(entry.ends_at));
    setAlsoUpdateDueAt(false);
    setEditDueAt(toLocalInput(entry.ends_at));
    setEditError(null);
  }

  async function saveEdit(allowOverlap = false) {
    if (!editingEntry) return;
    setEditError(null);
    const res = await fetch(`/api/schedule-entries/${editingEntry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        starts_at: new Date(editStart).toISOString(),
        ends_at: new Date(editEnd).toISOString(),
        allow_overlap: allowOverlap,
        confirm_task_due_at_update: Boolean(editingEntry.task_id && alsoUpdateDueAt),
        ...(editingEntry.task_id && alsoUpdateDueAt && editDueAt
          ? { new_task_due_at: new Date(editDueAt).toISOString() }
          : {}),
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.status === 409) {
      setEditError(json?.error?.message ?? "Overlap detected with another session.");
      return;
    }
    if (!res.ok) {
      setEditError(json?.error?.message ?? "Could not update schedule entry.");
      return;
    }
    setEditingEntry(null);
    await refreshEntries();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/schedule-entries/${id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshEntries();
    }
  }

  const visibleEntries = useMemo(() => {
    const anchor = new Date(`${anchorDate}T00:00:00`);
    const now = new Date();
    return entries.filter((entry) => {
      if (domainFilter !== "all" && entry.domain !== domainFilter) return false;
      // Expired one-time events move out of active/upcoming views into History (Sec 5.4, AC-05)
      if (!entry.template_id && new Date(entry.ends_at) < now && view === "agenda") {
        return false;
      }
      const start = new Date(entry.starts_at);
      if (view === "day") {
        return entry.starts_at.slice(0, 10) === anchorDate;
      }
      if (view === "week") {
        const weekEnd = new Date(anchor.getTime() + 7 * 86400000);
        return start >= anchor && start < weekEnd;
      }
      if (view === "month") {
        return (
          start.getFullYear() === anchor.getFullYear() &&
          start.getMonth() === anchor.getMonth()
        );
      }
      return true;
    });
  }, [entries, domainFilter, anchorDate, view]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{pageTitle}</h1>
          <p className="text-sm text-[var(--text-muted)]">
            View Day, Week, Month, and Agenda schedules ({timezone}). Overlaps trigger conflict warnings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showForm ? "Close" : "Schedule Entry"}</span>
        </button>
      </div>

      {showForm && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-base font-semibold">New Schedule Entry</h2>
          {errorMsg && (
            <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm space-y-1.5">
              <p>{errorMsg}</p>
              {overlapConflict && (
                <button
                  type="button"
                  onClick={() => handleCreate(true)}
                  className="underline font-semibold"
                >
                  Save anyway with overlap
                </button>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCreate(false);
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <label htmlFor="sch-title" className="block text-sm font-medium mb-1">
                Title
              </label>
              <input
                id="sch-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Data Structures Lecture or Gym Session"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="sch-domain" className="block text-sm font-medium mb-1">
                Domain
              </label>
              <select
                id="sch-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as Domain)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="academic">Academic</option>
                <option value="general">General</option>
              </select>
            </div>

            <div>
              <label htmlFor="sch-kind" className="block text-sm font-medium mb-1">
                Entry Type
              </label>
              <select
                id="sch-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as ScheduleKind)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              >
                <option value="event">Event</option>
                <option value="task_session">Task Session</option>
                <option value="study">Study</option>
                <option value="lecture">Lecture</option>
                <option value="routine">Routine</option>
                <option value="protected">Protected Block</option>
              </select>
            </div>

            <div>
              <label htmlFor="sch-start" className="block text-sm font-medium mb-1">
                Starts at
              </label>
              <input
                id="sch-start"
                type="datetime-local"
                required
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="sch-end" className="block text-sm font-medium mb-1">
                Ends at
              </label>
              <input
                id="sch-end"
                type="datetime-local"
                required
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={createTask}
                  onChange={(e) => setCreateTask(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Create linked task in the same transaction</span>
              </label>
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Schedule Entry</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* View & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Calendar view mode" className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {(["day", "week", "month", "agenda"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={view === m}
              type="button"
              onClick={() => setView(m)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize min-h-[36px] transition ${
                view === m
                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Reference date"
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
          />
          <select
            aria-label="Filter schedule by domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as "all" | Domain)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
          >
            <option value="all">All Domains</option>
            <option value="academic">Academic</option>
            <option value="general">General</option>
          </select>
        </div>
      </div>

      {/* Accessible Chronological List / Schedule Grid */}
      {visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <CalendarDays className="h-8 w-8 mx-auto text-[var(--text-muted)]" aria-hidden="true" />
          <p className="font-semibold">No scheduled entries in this {view} window</p>
          <p className="text-sm text-[var(--text-muted)]">
            Add an event or switch views/date to inspect your schedule.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5" aria-label="Scheduled entries list">
          {visibleEntries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm">{entry.title}</span>
                  <DomainBadge domain={entry.domain} />
                  <span className="text-xs capitalize rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-muted)]">
                    {entry.kind.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {new Date(entry.starts_at).toLocaleString()} –{" "}
                  {new Date(entry.ends_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {entry.task_id ? " · Linked to task" : ""}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs capitalize font-medium text-[var(--text-muted)]">
                  {entry.status.replace("_", " ")}
                </span>
                <button
                  type="button"
                  aria-label={`Reschedule ${entry.title}`}
                  onClick={() => startEdit(entry)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${entry.title}`}
                  onClick={() => handleDelete(entry.id)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Reschedule Modal (TASK-09) */}
      {editingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resched-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xl">
            <h2 id="resched-title" className="text-lg font-bold">
              Reschedule &ldquo;{editingEntry.title}&rdquo;
            </h2>

            {editError && (
              <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm space-y-1">
                <p>{editError}</p>
                <button type="button" onClick={() => saveEdit(true)} className="underline font-semibold">
                  Save anyway with overlap
                </button>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="edit-start" className="block text-xs font-medium mb-1">
                  Session start
                </label>
                <input
                  id="edit-start"
                  type="datetime-local"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="edit-end" className="block text-xs font-medium mb-1">
                  Session end
                </label>
                <input
                  id="edit-end"
                  type="datetime-local"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                />
              </div>

              {editingEntry.task_id && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2">
                  <label className="flex items-start gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoUpdateDueAt}
                      onChange={(e) => setAlsoUpdateDueAt(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded"
                    />
                    <span>
                      Also update linked task&apos;s due date? (By default, moving a session never changes
                      your task deadline.)
                    </span>
                  </label>
                  {alsoUpdateDueAt && (
                    <input
                      aria-label="New task due date"
                      type="datetime-local"
                      value={editDueAt}
                      onChange={(e) => setEditDueAt(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveEdit(false)}
                className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
