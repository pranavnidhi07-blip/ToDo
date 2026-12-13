"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { DomainBadge, PriorityBadge, StatusBadge } from "@/components/ui/DomainBadges";
import {
  getEffectivePriority,
  isTaskOverdue,
  type Domain,
  type Priority,
  type TaskRecord,
  type TaskStatus,
} from "@/types/domain";

export function TasksWorkspace({
  initialTasks,
  timezone,
  initialDomainFilter,
  openComposerInitially,
}: {
  initialTasks: TaskRecord[];
  timezone: string;
  initialDomainFilter?: Domain;
  openComposerInitially?: boolean;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskRecord[]>(initialTasks);
  const [domainFilter, setDomainFilter] = useState<"all" | Domain>(initialDomainFilter ?? "all");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | Priority>("all");
  const [hideCompleted, setHideCompleted] = useState(false);

  // Composer state
  const [showComposer, setShowComposer] = useState(Boolean(openComposerInitially));
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<Domain>(initialDomainFilter ?? "general");
  const [category, setCategory] = useState("general");
  const [priority, setPriority] = useState<Priority>("medium");
  const [dueAtLocal, setDueAtLocal] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("45");
  const [checklistDraft, setChecklistDraft] = useState("");
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [startsAtLocal, setStartsAtLocal] = useState("");
  const [endsAtLocal, setEndsAtLocal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictPrompt, setConflictPrompt] = useState(false);

  // Delete confirmation state for tasks with linked schedule entries
  const [deleteDialog, setDeleteDialog] = useState<{
    taskId: string;
    title: string;
    conflictCount: number;
  } | null>(null);

  async function refreshTasks() {
    const res = await fetch("/api/tasks?page=1&page_size=100");
    if (res.ok) {
      const json = await res.json();
      setTasks(json.data.items ?? []);
    }
    router.refresh();
  }

  async function handleCreate(allowOverlap = false) {
    setErrorMsg(null);
    setConflictPrompt(false);
    setSubmitting(true);

    try {
      const checklistItems = checklistDraft
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((label) => ({ label, is_done: false }));

      const payload: Record<string, unknown> = {
        domain,
        title: title.trim(),
        category: category.trim() || "general",
        priority_override: priority,
        due_at: dueAtLocal ? new Date(dueAtLocal).toISOString() : null,
        estimated_minutes: estimatedMinutes ? Number(estimatedMinutes) : null,
        source: "manual",
        checklist_items: checklistItems.length > 0 ? checklistItems : undefined,
      };

      if (scheduleEnabled && startsAtLocal && endsAtLocal) {
        payload.schedule = {
          starts_at: new Date(startsAtLocal).toISOString(),
          ends_at: new Date(endsAtLocal).toISOString(),
          timezone,
          kind: "task_session",
          allow_overlap: allowOverlap,
        };
      }

      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);
      if (res.status === 409) {
        setConflictPrompt(true);
        setErrorMsg(json?.error?.message ?? "Schedule overlap detected.");
        return;
      }

      if (!res.ok) {
        setErrorMsg(json?.error?.message ?? "Could not create task.");
        return;
      }

      setTitle("");
      setChecklistDraft("");
      setDueAtLocal("");
      setStartsAtLocal("");
      setEndsAtLocal("");
      setScheduleEnabled(false);
      setShowComposer(false);
      await refreshTasks();
    } catch {
      setErrorMsg("Network error while creating task.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(taskId: string, nextStatus: TaskStatus) {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await refreshTasks();
    }
  }

  async function toggleChecklistItem(taskId: string, itemId: string, currentDone: boolean) {
    const res = await fetch(`/api/tasks/${taskId}/checklist`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, is_done: !currentDone }),
    });
    if (res.ok) {
      await refreshTasks();
    }
  }

  async function handleDelete(task: TaskRecord) {
    const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (res.status === 409) {
      const json = await res.json().catch(() => null);
      setDeleteDialog({
        taskId: task.id,
        title: task.title,
        conflictCount: json?.error?.conflicts?.length ?? 1,
      });
      return;
    }
    if (res.ok) {
      await refreshTasks();
    }
  }

  async function confirmDelete(linkedAction: "unlink" | "delete_links") {
    if (!deleteDialog) return;
    const res = await fetch(
      `/api/tasks/${deleteDialog.taskId}?confirm=true&linked_action=${linkedAction}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDeleteDialog(null);
      await refreshTasks();
    }
  }

  const filteredTasks = tasks.filter((t) => {
    if (domainFilter !== "all" && t.domain !== domainFilter) return false;
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (priorityFilter !== "all" && getEffectivePriority(t) !== priorityFilter) return false;
    if (hideCompleted && t.status === "completed") return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Unified task list with clear Academic &amp; General labels and linked schedule sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowComposer((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 min-h-[44px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showComposer ? "Close Form" : "New Task"}</span>
        </button>
      </div>

      {/* Composer */}
      {showComposer && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xs">
          <h2 className="text-base font-semibold">Create Task</h2>
          {errorMsg && (
            <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm space-y-2">
              <p>{errorMsg}</p>
              {conflictPrompt && (
                <button
                  type="button"
                  onClick={() => handleCreate(true)}
                  className="underline font-semibold"
                >
                  Schedule anyway (keep both overlapping entries)
                </button>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCreate(false);
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="task-title" className="block text-sm font-medium mb-1">
                  Title
                </label>
                <input
                  id="task-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Complete Algorithms Module 2 problem set"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="task-domain" className="block text-sm font-medium mb-1">
                  Domain
                </label>
                <select
                  id="task-domain"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value as Domain)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="academic">Academic</option>
                  <option value="general">General</option>
                </select>
              </div>

              <div>
                <label htmlFor="task-priority" className="block text-sm font-medium mb-1">
                  Priority
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div>
                <label htmlFor="task-category" className="block text-sm font-medium mb-1">
                  Category
                </label>
                <input
                  id="task-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="assignment, coding, errands..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="task-due" className="block text-sm font-medium mb-1">
                  Due date &amp; time (optional)
                </label>
                <input
                  id="task-due"
                  type="datetime-local"
                  value={dueAtLocal}
                  onChange={(e) => setDueAtLocal(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="task-mins" className="block text-sm font-medium mb-1">
                  Estimated minutes
                </label>
                <input
                  id="task-mins"
                  type="number"
                  min={1}
                  max={1440}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="task-checklist" className="block text-sm font-medium mb-1">
                  Checklist items (one per line, optional)
                </label>
                <textarea
                  id="task-checklist"
                  rows={2}
                  value={checklistDraft}
                  onChange={(e) => setChecklistDraft(e.target.value)}
                  placeholder="Read chapter 3&#10;Solve 5 exercises"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={scheduleEnabled}
                  onChange={(e) => setScheduleEnabled(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Also schedule an initial time session (atomic transaction)</span>
              </label>

              {scheduleEnabled && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sched-start" className="block text-xs font-medium mb-1">
                      Session start
                    </label>
                    <input
                      id="sched-start"
                      type="datetime-local"
                      required={scheduleEnabled}
                      value={startsAtLocal}
                      onChange={(e) => setStartsAtLocal(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="sched-end" className="block text-xs font-medium mb-1">
                      Session end
                    </label>
                    <input
                      id="sched-end"
                      type="datetime-local"
                      required={scheduleEnabled}
                      value={endsAtLocal}
                      onChange={(e) => setEndsAtLocal(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 disabled:opacity-60 min-h-[44px]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Create Task</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filters */}
      <section aria-label="Task filters" className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by domain"
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value as "all" | Domain)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
        >
          <option value="all">All Domains</option>
          <option value="academic">Academic</option>
          <option value="general">General</option>
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as "all" | Priority)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
        >
          <option value="all">All Priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | TaskStatus)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
        >
          <option value="all">All Statuses</option>
          <option value="not_started">Not Started</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="skipped">Skipped</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <button
          type="button"
          onClick={() => setHideCompleted((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
        >
          {hideCompleted ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          <span>{hideCompleted ? "Show Completed" : "Collapse Completed"}</span>
        </button>
      </section>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <p className="font-semibold">No matching tasks</p>
          <p className="text-sm text-[var(--text-muted)]">
            Create a task or adjust your filters to see items here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            const effectivePriority = getEffectivePriority(task);
            return (
              <li
                key={task.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      aria-label={
                        task.status === "completed" ? `Reopen ${task.title}` : `Complete ${task.title}`
                      }
                      onClick={() =>
                        handleStatusChange(
                          task.id,
                          task.status === "completed" ? "not_started" : "completed"
                        )
                      }
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                        task.status === "completed"
                          ? "border-[var(--success-fg)] bg-[var(--success-bg)] text-[var(--success-fg)]"
                          : "border-[var(--border-subtle)] hover:border-[var(--accent-primary)]"
                      }`}
                    >
                      {task.status === "completed" && <Check className="h-4 w-4" />}
                    </button>
                    <div className="space-y-1 min-w-0">
                      <p
                        className={`font-semibold text-sm sm:text-base ${
                          task.status === "completed" ? "line-through text-[var(--text-muted)]" : ""
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="capitalize">{task.category}</span>
                        {task.due_at && (
                          <span>· Due {new Date(task.due_at).toLocaleString()}</span>
                        )}
                        {task.estimated_minutes && <span>· {task.estimated_minutes} min</span>}
                        {(task.schedule_entries?.length ?? 0) > 0 && (
                          <span>· {task.schedule_entries?.length} linked session(s)</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <DomainBadge domain={task.domain} />
                    <PriorityBadge priority={effectivePriority} />
                    <StatusBadge status={task.status} overdue={overdue} />

                    <select
                      aria-label={`Change status for ${task.title}`}
                      value={task.status}
                      onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs min-h-[34px]"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="skipped">Skipped</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => handleDelete(task)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {task.checklist_items && task.checklist_items.length > 0 && (
                  <div className="pl-9 space-y-1.5">
                    <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1">
                      <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Checklist</span>
                    </p>
                    <ul className="space-y-1">
                      {task.checklist_items.map((item) => (
                        <li key={item.id}>
                          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.is_done}
                              onChange={() =>
                                toggleChecklistItem(task.id, item.id, item.is_done)
                              }
                              className="h-3.5 w-3.5 rounded"
                            />
                            <span className={item.is_done ? "line-through text-[var(--text-muted)]" : ""}>
                              {item.label}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Safe Delete Dialog for linked tasks (Sec 6.1) */}
      {deleteDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xl">
            <h2 id="delete-dialog-title" className="text-lg font-bold">
              Task has {deleteDialog.conflictCount} linked schedule session(s)
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Choose how to handle scheduled entries linked to &ldquo;{deleteDialog.title}&rdquo;.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => confirmDelete("unlink")}
                className="w-full rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
              >
                Delete task &amp; keep schedule entries as unlinked events
              </button>
              <button
                type="button"
                onClick={() => confirmDelete("delete_links")}
                className="w-full rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] px-4 py-2.5 text-sm font-semibold min-h-[44px]"
              >
                Delete task &amp; all linked schedule entries
              </button>
              <button
                type="button"
                onClick={() => setDeleteDialog(null)}
                className="w-full rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-medium min-h-[44px]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
