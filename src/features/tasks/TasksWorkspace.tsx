"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  ListChecks,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { DomainBadge, PriorityBadge, StatusBadge } from "@/components/ui/DomainBadges";
import { EmptyState } from "@/components/ui/StateViews";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getEffectivePriority,
  isTaskOverdue,
  type Domain,
  type Priority,
  type TaskRecord,
  type TaskStatus,
} from "@/types/domain";

type TaskPresetView = "all" | "today" | "upcoming" | "completed" | "overdue";
type SortBy = "due_at" | "priority" | "newest";

export function TasksWorkspace({
  initialTasks,
  timezone,
  initialDomainFilter,
  initialSearchQuery = "",
  openComposerInitially,
}: {
  initialTasks: TaskRecord[];
  timezone: string;
  initialDomainFilter?: Domain;
  initialSearchQuery?: string;
  openComposerInitially?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<TaskRecord[]>(initialTasks);
  const [presetView, setPresetView] = useState<TaskPresetView>("all");
  const [domainFilter, setDomainFilter] = useState<"all" | Domain>(initialDomainFilter ?? "all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | Priority>("all");
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [sortBy, setSortBy] = useState<SortBy>("due_at");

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

  // Quick edit modal state
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPriority, setEditPriority] = useState<Priority>("medium");
  const [editDueLocal, setEditDueLocal] = useState("");

  // Delete confirmation state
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
      showToast({ message: "Task created and saved." });
      await refreshTasks();
    } catch {
      setErrorMsg("Network error while creating task.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(task: TaskRecord, nextStatus: TaskStatus) {
    const prevStatus = task.status;
    // Optimistic update
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));

    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });

    if (!res.ok) {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: prevStatus } : t)));
      showToast({ message: "Failed to update task status.", tone: "error" });
      return;
    }

    if (nextStatus === "completed" && prevStatus !== "completed") {
      showToast({
        message: `Completed "${task.title}"`,
        undoLabel: "Undo",
        onUndo: async () => {
          await fetch(`/api/tasks/${task.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: prevStatus }),
          });
          await refreshTasks();
        },
      });
    }
    await refreshTasks();
  }

  async function duplicateTask(task: TaskRecord) {
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: task.domain,
        title: `${task.title} (Copy)`,
        description: task.description,
        category: task.category,
        priority_override: getEffectivePriority(task),
        due_at: task.due_at,
        estimated_minutes: task.estimated_minutes,
        source: "manual",
      }),
    });
    if (res.ok) {
      showToast({ message: `Duplicated "${task.title}"` });
      await refreshTasks();
    }
  }

  function startQuickEdit(task: TaskRecord) {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditPriority(getEffectivePriority(task));
    setEditDueLocal(task.due_at ? toLocalInput(task.due_at) : "");
  }

  async function saveQuickEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTask) return;
    const res = await fetch(`/api/tasks/${editingTask.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editTitle.trim(),
        priority_override: editPriority,
        due_at: editDueLocal ? new Date(editDueLocal).toISOString() : null,
      }),
    });
    if (res.ok) {
      setEditingTask(null);
      showToast({ message: "Task updated." });
      await refreshTasks();
    }
  }

  function moveTaskOrder(taskId: string, direction: -1 | 1) {
    setTasks((prev) => {
      const idx = prev.findIndex((t) => t.id === taskId);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      if (moved) copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }

  async function toggleChecklistItem(taskId: string, itemId: string, currentDone: boolean) {
    const res = await fetch(`/api/tasks/${taskId}/checklist`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, is_done: !currentDone }),
    });
    if (res.ok) await refreshTasks();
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
      showToast({ message: `Deleted "${task.title}"` });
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
      showToast({ message: "Task deleted." });
      await refreshTasks();
    }
  }

  const filteredTasks = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const q = searchQuery.trim().toLowerCase();

    const list = tasks.filter((t) => {
      if (domainFilter !== "all" && t.domain !== domainFilter) return false;
      if (priorityFilter !== "all" && getEffectivePriority(t) !== priorityFilter) return false;
      if (q && !`${t.title} ${t.category} ${t.description ?? ""}`.toLowerCase().includes(q)) {
        return false;
      }

      const overdue = isTaskOverdue(t);
      if (presetView === "today") {
        return Boolean(t.due_at && t.due_at.slice(0, 10) === todayStr && t.status !== "completed");
      }
      if (presetView === "upcoming") {
        return Boolean(t.due_at && t.due_at.slice(0, 10) > todayStr && t.status !== "completed");
      }
      if (presetView === "completed") {
        return t.status === "completed";
      }
      if (presetView === "overdue") {
        return overdue;
      }
      return true;
    });

    if (sortBy === "priority") {
      const rank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
      return [...list].sort(
        (a, b) => rank[getEffectivePriority(a)] - rank[getEffectivePriority(b)]
      );
    }
    if (sortBy === "newest") {
      return [...list].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    return list;
  }, [tasks, domainFilter, priorityFilter, searchQuery, presetView, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Filter, reorder, duplicate, and schedule tasks synchronized across Calendar and Timetable.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowComposer((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 active:scale-[0.98] transition min-h-[44px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showComposer ? "Close Form" : "New Task"}</span>
        </button>
      </div>

      {/* Preset View Tabs (Sec 9.1) */}
      <div role="tablist" aria-label="Task preset views" className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 w-fit">
        {(
          [
            { id: "all", label: "All Tasks" },
            { id: "today", label: "Today's Tasks" },
            { id: "upcoming", label: "Upcoming" },
            { id: "completed", label: "Completed" },
            { id: "overdue", label: "Overdue" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={presetView === tab.id}
            type="button"
            onClick={() => setPresetView(tab.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold min-h-[36px] transition ${
              presetView === tab.id
                ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Composer */}
      {showComposer && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xs">
          <h2 className="text-base font-semibold">Create Task</h2>
          {errorMsg && (
            <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm space-y-2">
              <p>{errorMsg}</p>
              {conflictPrompt && (
                <button type="button" onClick={() => handleCreate(true)} className="underline font-semibold">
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
                  Checklist items (one per line)
                </label>
                <textarea
                  id="task-checklist"
                  rows={2}
                  value={checklistDraft}
                  onChange={(e) => setChecklistDraft(e.target.value)}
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
                <span>Also schedule an initial time session</span>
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

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Create Task</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search, Filter & Sort Controls */}
      <section aria-label="Task filters" className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            aria-label="Search tasks"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by title, category, or notes..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-sm min-h-[44px]"
          />
        </div>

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
          aria-label="Sort tasks"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm min-h-[44px]"
        >
          <option value="due_at">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="newest">Sort: Newest</option>
        </select>
      </section>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          title={searchQuery ? "No matching search results" : "No tasks in this view"}
          description={
            searchQuery
              ? `Nothing matched "${searchQuery}". Try clearing your search filter.`
              : "Create your first task or switch tabs to view scheduled work."
          }
          illustration="/illustrations/study.svg"
          ctaLabel="Add Task"
          onCtaClick={() => setShowComposer(true)}
        />
      ) : (
        <ul className="space-y-3">
          {filteredTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            const effectivePriority = getEffectivePriority(task);
            return (
              <li
                key={task.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 hover:shadow-sm transition duration-150"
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
                          task,
                          task.status === "completed" ? "not_started" : "completed"
                        )
                      }
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition duration-150 active:scale-90 ${
                        task.status === "completed"
                          ? "border-[var(--success-fg)] bg-[var(--success-bg)] text-[var(--success-fg)]"
                          : "border-[var(--border-subtle)] hover:border-[var(--accent-primary)]"
                      }`}
                    >
                      {task.status === "completed" && <Check className="h-4 w-4" />}
                    </button>
                    <div className="space-y-1 min-w-0">
                      <p
                        className={`font-semibold text-sm sm:text-base transition ${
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

                  <div className="flex flex-wrap items-center gap-1.5">
                    <DomainBadge domain={task.domain} />
                    <PriorityBadge priority={effectivePriority} />
                    <StatusBadge status={task.status} overdue={overdue} />

                    <button
                      type="button"
                      aria-label={`Move ${task.title} up`}
                      onClick={() => moveTaskOrder(task.id, -1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${task.title} down`}
                      onClick={() => moveTaskOrder(task.id, 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit ${task.title}`}
                      onClick={() => startQuickEdit(task)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Duplicate ${task.title}`}
                      onClick={() => duplicateTask(task)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => handleDelete(task)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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

      {/* Quick Edit Modal */}
      {editingTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-edit-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={saveQuickEdit}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xl"
          >
            <h2 id="quick-edit-title" className="text-lg font-bold">
              Quick Edit Task
            </h2>
            <div>
              <label htmlFor="qe-title" className="block text-xs font-medium mb-1">
                Title
              </label>
              <input
                id="qe-title"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="qe-prio" className="block text-xs font-medium mb-1">
                  Priority
                </label>
                <select
                  id="qe-prio"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as Priority)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label htmlFor="qe-due" className="block text-xs font-medium mb-1">
                  Due Date
                </label>
                <input
                  id="qe-due"
                  type="datetime-local"
                  value={editDueLocal}
                  onChange={(e) => setEditDueLocal(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[40px]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Delete Dialog */}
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

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
