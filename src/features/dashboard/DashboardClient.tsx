"use client";

import Link from "next/link";
import {
  Bell,
  Calendar,
  CalendarClock,
  CheckSquare,
  Clock,
  Compass,
  GraduationCap,
  Plus,
} from "lucide-react";
import { MotionCard } from "@/components/motion/MotionCard";
import { DomainBadge, PriorityBadge } from "@/components/ui/DomainBadges";
import { AnimatedProgressBar, EmptyState } from "@/components/ui/StateViews";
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
  displayName = "there",
  missedRecoveries = [],
}: {
  summary: DashboardSummaryData;
  timezone: string;
  displayName?: string;
  missedRecoveries?: MissedSessionItem[];
}) {
  const academicDenom = summary.academic.open_count + summary.academic.completed_count;
  const academicPct =
    academicDenom > 0 ? (summary.academic.completed_count / academicDenom) * 100 : 0;

  const generalDenom = summary.general.open_count + summary.general.completed_count;
  const generalPct =
    generalDenom > 0 ? (summary.general.completed_count / generalDenom) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Welcome Area & Quick Actions (Sec 6) */}
      <MotionCard className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Welcome back, {displayName}
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Daily overview ({timezone}) with Academic &amp; General progress clearly separated.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/tasks?new=1"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-primary-contrast)] shadow-xs hover:opacity-95 transition min-h-[40px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Task</span>
            </Link>
            <Link
              href="/calendar?new=1"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] transition min-h-[40px]"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Add Study Session</span>
            </Link>
            <Link
              href="/reminders"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] transition min-h-[40px]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>Add Reminder</span>
            </Link>
            <Link
              href="/academic"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] transition min-h-[40px]"
            >
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              <span>Add Subject</span>
            </Link>
            <Link
              href="/timetable"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] transition min-h-[40px]"
            >
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              <span>View Timetable</span>
            </Link>
          </div>
        </div>
      </MotionCard>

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
        <MotionCard className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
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
        </MotionCard>

        <MotionCard className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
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
            <EmptyState
              title="No urgent focus items"
              description="Add your first task to see smart priority recommendations here."
              illustration="/illustrations/study.svg"
              ctaLabel="Add Your First Task"
              ctaHref="/tasks?new=1"
            />
          ) : (
            <ul className="space-y-2.5">
              {summary.priority_focus.map(({ task, reason, effectivePriority }) => (
                <li
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-3 hover:-translate-y-0.5 transition duration-150"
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
        </MotionCard>
      </div>

      {/* Strictly Separated Academic and General Panels with Animated Progress Bars */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-label="Academic panel"
          className="rounded-2xl border border-[var(--academic-border)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--academic-fg)]">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
              <span>Academic</span>
            </h2>
            <Link href="/academic" className="text-xs font-semibold text-[var(--academic-fg)] hover:underline">
              Open Academic
            </Link>
          </div>
          <AnimatedProgressBar
            percent={academicPct}
            colorClass="bg-indigo-500"
            label={`Academic task completion (${summary.academic.completed_count}/${academicDenom})`}
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <MiniStat label="Open" value={summary.academic.open_count} />
            <MiniStat label="Completed" value={summary.academic.completed_count} />
            <MiniStat label="Overdue" value={summary.academic.overdue_count} />
            <MiniStat label="Sessions" value={summary.academic.today_sessions_count} />
          </div>
        </section>

        <section
          aria-label="General panel"
          className="rounded-2xl border border-[var(--general-border)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--general-fg)]">
              <Compass className="h-5 w-5" aria-hidden="true" />
              <span>General</span>
            </h2>
            <Link href="/general" className="text-xs font-semibold text-[var(--general-fg)] hover:underline">
              Open General
            </Link>
          </div>
          <AnimatedProgressBar
            percent={generalPct}
            colorClass="bg-emerald-500"
            label={`General task completion (${summary.general.completed_count}/${generalDenom})`}
          />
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
          <EmptyState
            title="Your agenda is clear today"
            description="Schedule a lecture, study block, or personal activity to build your day."
            illustration="/illustrations/routine.svg"
            ctaLabel="Schedule Activity"
            ctaHref="/calendar?new=1"
          />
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
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1 hover:-translate-y-0.5 hover:shadow-sm transition duration-150">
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
