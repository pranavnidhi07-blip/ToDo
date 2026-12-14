"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Clock, Edit3, GripVertical, Loader2, Plus, Trash2 } from "lucide-react";
import { DomainBadge } from "@/components/ui/DomainBadges";
import { EmptyState } from "@/components/ui/StateViews";
import { useToast } from "@/components/ui/ToastProvider";
import { findFreeIntervals } from "@/lib/scheduling/availability";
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
  const { showToast } = useToast();
  const [entries, setEntries] = useState<ScheduleEntryRecord[]>(initialEntries);
  const [view, setView] = useState<ViewMode>(defaultView);
  const [domainFilter, setDomainFilter] = useState<"all" | Domain>("all");
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [draggingId, setDraggingId] = useState<string | null>(null);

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

  // Event Details / Reschedule modal state (Sec 11 & TASK-09)
  const [selectedEntry, setSelectedEntry] = useState<ScheduleEntryRecord | null>(null);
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
      showToast({ message: "Schedule entry saved." });
      await refreshEntries();
    } finally {
      setSubmitting(false);
    }
  }

  function openEntryModal(entry: ScheduleEntryRecord) {
    setSelectedEntry(entry);
    setEditStart(toLocalInput(entry.starts_at));
    setEditEnd(toLocalInput(entry.ends_at));
    setAlsoUpdateDueAt(false);
    setEditDueAt(toLocalInput(entry.ends_at));
    setEditError(null);
  }

  async function saveEdit(allowOverlap = false) {
    if (!selectedEntry) return;
    setEditError(null);
    const res = await fetch(`/api/schedule-entries/${selectedEntry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        starts_at: new Date(editStart).toISOString(),
        ends_at: new Date(editEnd).toISOString(),
        allow_overlap: allowOverlap,
        confirm_task_due_at_update: Boolean(selectedEntry.task_id && alsoUpdateDueAt),
        ...(selectedEntry.task_id && alsoUpdateDueAt && editDueAt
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
    setSelectedEntry(null);
    showToast({ message: "Session rescheduled." });
    await refreshEntries();
  }

  async function moveEntryToSlot(entryId: string, slotStartMs: number, slotEndMs: number) {
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) return;
    const origDurationMs = Math.max(
      15 * 60000,
      new Date(entry.ends_at).getTime() - new Date(entry.starts_at).getTime()
    );
    const nextEndMs = Math.min(slotEndMs, slotStartMs + origDurationMs);

    const res = await fetch(`/api/schedule-entries/${entryId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        starts_at: new Date(slotStartMs).toISOString(),
        ends_at: new Date(nextEndMs).toISOString(),
        allow_overlap: false,
      }),
    });
    if (res.status === 409) {
      showToast({ message: "Cannot move: overlaps an existing commitment.", tone: "error" });
      return;
    }
    if (res.ok) {
      showToast({ message: `Moved "${entry.title}" to open slot.` });
      await refreshEntries();
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/schedule-entries/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSelectedEntry(null);
      showToast({ message: "Schedule entry deleted." });
      await refreshEntries();
    }
  }

  const visibleEntries = useMemo(() => {
    const anchor = new Date(`${anchorDate}T00:00:00`);
    const now = new Date();
    return entries.filter((entry) => {
      if (domainFilter !== "all" && entry.domain !== domainFilter) return false;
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

  // Compute Free-Time Slots for anchorDate (07:00 - 22:00) (Sec 10)
  const freeSlotsForDay = useMemo(() => {
    const dayStart = new Date(`${anchorDate}T07:00:00`);
    const dayEnd = new Date(`${anchorDate}T22:00:00`);
    const fixed = entries
      .filter((e) => e.status === "scheduled" || e.status === "in_progress")
      .map((e) => ({
        startsAtMs: new Date(e.starts_at).getTime(),
        endsAtMs: new Date(e.ends_at).getTime(),
      }));
    return findFreeIntervals(dayStart, dayEnd, fixed, 30);
  }, [entries, anchorDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{pageTitle}</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Day, Week, Month &amp; Agenda ({timezone}). Drag flexible sessions onto free-time slots or click to inspect.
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
                <button type="button" onClick={() => handleCreate(true)} className="underline font-semibold">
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
                <option value="lab">Lab / Practical</option>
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

      {/* Free-Time Slots Bar (Drop Targets for Drag-and-Drop Flexible Sessions, Sec 10) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Available Free-Time Windows on {anchorDate} (Drop a flexible session here)</span>
        </h2>
        {freeSlotsForDay.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No free 30+ minute windows remaining on {anchorDate}.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {freeSlotsForDay.map((slot) => (
              <div
                key={slot.startsAtMs}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain") || draggingId;
                  if (id) moveEntryToSlot(id, slot.startsAtMs, slot.endsAtMs);
                  setDraggingId(null);
                }}
                className="rounded-xl border border-dashed border-[var(--accent-primary)]/50 bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
              >
                {new Date(slot.startsAtMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                {new Date(slot.endsAtMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} (
                {Math.round((slot.endsAtMs - slot.startsAtMs) / 60000)}m)
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Schedule List */}
      {visibleEntries.length === 0 ? (
        <EmptyState
          title={`No scheduled entries in this ${view} window`}
          description="Schedule a lecture, study session, or personal activity to populate your view."
          illustration="/illustrations/routine.svg"
          ctaLabel="Schedule Entry"
          onCtaClick={() => setShowForm(true)}
        />
      ) : (
        <ul className="space-y-2.5" aria-label="Scheduled entries list">
          {visibleEntries.map((entry) => {
            const isFlexible =
              entry.kind !== "protected" && entry.kind !== "lecture" && entry.kind !== "lab";
            return (
              <li
                key={entry.id}
                draggable={isFlexible}
                onDragStart={(e) => {
                  setDraggingId(entry.id);
                  e.dataTransfer.setData("text/plain", entry.id);
                }}
                onClick={() => openEntryModal(entry)}
                className="cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3 hover:shadow-sm transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isFlexible && (
                    <GripVertical
                      className="h-4 w-4 text-[var(--text-muted)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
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
                </div>

                <div
                  className="flex items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-xs capitalize font-medium text-[var(--text-muted)]">
                    {entry.status.replace("_", " ")}
                  </span>
                  <button
                    type="button"
                    aria-label={`Edit ${entry.title}`}
                    onClick={() => openEntryModal(entry)}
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
            );
          })}
        </ul>
      )}

      {/* Event Details & Reschedule Modal (Sec 11 & TASK-09) */}
      {selectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resched-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="resched-title" className="text-lg font-bold">
                  {selectedEntry.title}
                </h2>
                <p className="text-xs text-[var(--text-muted)] capitalize">
                  {selectedEntry.domain} · {selectedEntry.kind.replace("_", " ")} ·{" "}
                  {selectedEntry.status}
                </p>
              </div>
              <CalendarDays className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
            </div>

            {selectedEntry.location_notes && (
              <p className="text-xs rounded-xl bg-[var(--bg-canvas)] p-3 text-[var(--text-muted)]">
                {selectedEntry.location_notes}
              </p>
            )}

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

              {selectedEntry.task_id && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2">
                  <label className="flex items-start gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoUpdateDueAt}
                      onChange={(e) => setAlsoUpdateDueAt(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded"
                    />
                    <span>
                      Also update linked task&apos;s due date? (Moving a session never changes your task
                      deadline silently.)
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

            <div className="flex justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleDelete(selectedEntry.id)}
                className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] px-3.5 py-2 text-xs font-semibold min-h-[44px]"
              >
                Delete
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm min-h-[44px]"
                >
                  Close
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
