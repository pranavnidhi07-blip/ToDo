import Link from "next/link";
import { Calendar, CheckSquare, Clock, Compass, GraduationCap, Plus } from "lucide-react";
import { DomainBadge, PriorityBadge } from "@/components/ui/DomainBadges";
import {
  MissedRecoveryPanel,
  type MissedSessionItem,
} from "@/features/dashboard/MissedRecoveryPanel";
import type { Priority, ScheduleEntryRecord, TaskRecord } from "@/types/domain";

interface DomainMetrics {
  open_count: number;
  completed_count: number;
  overdue_count: number;
  today_sessions_count: number;
  planned_minutes: number;
  completed_minutes: number;
}

export interface DashboardSummaryData {
  today_summary: {
    planned_items: number;
    completed_items: number;
    pending_items: number;
    overdue_items: number;
    planned_minutes: number;
    completed_minutes: number;
  };
  academic: DomainMetrics;
  general: DomainMetrics;
  agenda: ScheduleEntryRecord[];
  priority_focus: Array<{
    task: TaskRecord;
    score: number;
    reason: string;
    overdue: boolean;
    effectivePriority: Priority;
  }>;
  next_activity: ScheduleEntryRecord | null;
  free_minutes_until_next: number | null;
  missed_sessions: ScheduleEntryRecord[];
}

function formatHours(minutes: number): string {
  const hrs = Math.round((minutes / 60) * 10) / 10;
  return `${hrs}h`;
}

function formatLocalTime(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}

export function DashboardClient({
  summary,
  timezone,
  missedRecoveries = [],
}: {
  summary: DashboardSummaryData;
  timezone: string;
  missedRecoveries?: MissedSessionItem[];
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Combined daily overview ({timezone}) with Academic &amp; General progress separated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/tasks?new=1"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] shadow-xs hover:opacity-95 min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Task</span>
          </Link>
          <Link
            href="/calendar?new=1"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--bg-elevated)] min-h-[44px]"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Schedule Activity</span>
          </Link>
        </div>
      </div>

      {/* Today Summary */}
      <section aria-label="Today summary" className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Pending Tasks" value={String(summary.today_summary.pending_items)} />
        <SummaryCard label="Completed" value={String(summary.today_summary.completed_items)} />
        <SummaryCard
          label="Overdue"
          value={String(summary.today_summary.overdue_items)}
          tone={summary.today_summary.overdue_items > 0 ? "danger" : "neutral"}
        />
        <SummaryCard
          label="Today's Hours"
          value={`${formatHours(summary.today_summary.completed_minutes)} / ${formatHours(
            summary.today_summary.planned_minutes
          )}`}
        />
      </section>

      <MissedRecoveryPanel items={missedRecoveries} />

      {/* Next Activity + Priority Focus */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Next Activity &amp; Free Time</span>
            </h2>
            <Link href="/timetable" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              View Timetable
            </Link>
          </div>
          {summary.next_activity ? (
            <div className="rounded-xl bg-[var(--bg-elevated)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm">{summary.next_activity.title}</span>
                <DomainBadge domain={summary.next_activity.domain} />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {formatLocalTime(summary.next_activity.starts_at, timezone)} –{" "}
                {formatLocalTime(summary.next_activity.ends_at, timezone)}
                {summary.free_minutes_until_next !== null && summary.free_minutes_until_next > 0
                  ? ` · ${summary.free_minutes_until_next} min free before start`
                  : " · Active now"}
              </p>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">
              No upcoming scheduled sessions remaining today.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Priority Focus</span>
            </h2>
            <Link href="/tasks" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              All Tasks
            </Link>
          </div>
          {summary.priority_focus.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              No active priority items right now. Add a task to start planning.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {summary.priority_focus.map(({ task, reason, effectivePriority }) => (
                <li
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-medium truncate">{task.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">{reason}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <DomainBadge domain={task.domain} />
                    <PriorityBadge priority={effectivePriority} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Strictly Separated Academic and General Panels (Sec 4.2) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-label="Academic panel"
          className="rounded-2xl border border-[var(--academic-border)] bg-[var(--bg-surface)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--academic-fg)]">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
              <span>Academic</span>
            </h2>
            <Link href="/tasks?domain=academic" className="text-xs font-semibold text-[var(--academic-fg)] hover:underline">
              Filter Tasks
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <MiniStat label="Open" value={summary.academic.open_count} />
            <MiniStat label="Completed" value={summary.academic.completed_count} />
            <MiniStat label="Overdue" value={summary.academic.overdue_count} />
            <MiniStat label="Sessions" value={summary.academic.today_sessions_count} />
          </div>
        </section>

        <section
          aria-label="General panel"
          className="rounded-2xl border border-[var(--general-border)] bg-[var(--bg-surface)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--general-fg)]">
              <Compass className="h-5 w-5" aria-hidden="true" />
              <span>General</span>
            </h2>
            <Link href="/tasks?domain=general" className="text-xs font-semibold text-[var(--general-fg)] hover:underline">
              Filter Tasks
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <MiniStat label="Open" value={summary.general.open_count} />
            <MiniStat label="Completed" value={summary.general.completed_count} />
            <MiniStat label="Overdue" value={summary.general.overdue_count} />
            <MiniStat label="Sessions" value={summary.general.today_sessions_count} />
          </div>
        </section>
      </div>

      {/* Today's Agenda */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Today&apos;s Agenda</h2>
          <Link href="/calendar" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
            Open Calendar
          </Link>
        </div>
        {summary.agenda.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No scheduled events or task sessions for today yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {summary.agenda.map((entry) => (
              <li key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono text-[var(--text-muted)] w-28 shrink-0">
                    {formatLocalTime(entry.starts_at, timezone)} –{" "}
                    {formatLocalTime(entry.ends_at, timezone)}
                  </span>
                  <span className="text-sm font-medium truncate">{entry.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <DomainBadge domain={entry.domain} />
                  <span className="text-xs capitalize rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-muted)]">
                    {entry.status.replace("_", " ")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "danger";
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
      <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p
        className={`text-2xl font-bold tracking-tight ${
          tone === "danger" ? "text-[var(--danger-fg)]" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5">
      <p className="text-lg font-bold">{value}</p>
      <p className="text-[11px] text-[var(--text-muted)]">{label}</p>
    </div>
  );
}
