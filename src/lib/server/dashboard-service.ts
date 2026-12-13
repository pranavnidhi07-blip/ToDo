import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getEffectivePriority,
  isTaskOverdue,
  type ScheduleEntryRecord,
  type TaskRecord,
} from "@/types/domain";

function getUtcBoundsForLocalToday(timezone: string, now: Date) {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const localDate = formatter.format(now); // YYYY-MM-DD
    const dayStartGuess = new Date(`${localDate}T00:00:00Z`);
    // Compute offset at dayStartGuess in user's timezone
    const tzDate = new Date(
      dayStartGuess.toLocaleString("en-US", { timeZone: timezone })
    );
    const utcDate = new Date(
      dayStartGuess.toLocaleString("en-US", { timeZone: "UTC" })
    );
    const offsetMs = tzDate.getTime() - utcDate.getTime();
    const startUtc = new Date(dayStartGuess.getTime() - offsetMs);
    const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60 * 1000);
    return { startIso: startUtc.toISOString(), endIso: endUtc.toISOString() };
  } catch {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
}

export async function getDashboardSummary(
  supabase: SupabaseClient,
  userId: string,
  timezone: string
) {
  const now = new Date();
  const { startIso, endIso } = getUtcBoundsForLocalToday(timezone, now);

  const [tasksRes, entriesRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .is("archived_at", null)
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(200),
    supabase
      .from("schedule_entries")
      .select("*")
      .eq("user_id", userId)
      .lt("starts_at", endIso)
      .gt("ends_at", startIso)
      .not("status", "in", "(cancelled,archived)")
      .order("starts_at", { ascending: true }),
  ]);

  if (tasksRes.error) throw tasksRes.error;
  if (entriesRes.error) throw entriesRes.error;

  const tasks = (tasksRes.data ?? []) as TaskRecord[];
  const todayEntries = (entriesRes.data ?? []) as ScheduleEntryRecord[];

  const academicTasks = tasks.filter((t) => t.domain === "academic");
  const generalTasks = tasks.filter((t) => t.domain === "general");

  const buildDomainMetrics = (
    domainTasks: TaskRecord[],
    domainEntries: ScheduleEntryRecord[]
  ) => {
    const open = domainTasks.filter(
      (t) => t.status === "not_started" || t.status === "in_progress"
    );
    const completed = domainTasks.filter((t) => t.status === "completed");
    const overdue = domainTasks.filter((t) => isTaskOverdue(t, now));
    const plannedMinutes = domainEntries.reduce(
      (acc, e) =>
        acc +
        Math.max(
          0,
          Math.round(
            (new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime()) /
              60000
          )
        ),
      0
    );
    const completedMinutes = domainEntries
      .filter((e) => e.status === "completed")
      .reduce(
        (acc, e) =>
          acc +
          Math.max(
            0,
            Math.round(
              (new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime()) /
                60000
            )
          ),
        0
      );

    return {
      open_count: open.length,
      completed_count: completed.length,
      overdue_count: overdue.length,
      today_sessions_count: domainEntries.length,
      planned_minutes: plannedMinutes,
      completed_minutes: completedMinutes,
    };
  };

  const academicMetrics = buildDomainMetrics(
    academicTasks,
    todayEntries.filter((e) => e.domain === "academic")
  );
  const generalMetrics = buildDomainMetrics(
    generalTasks,
    todayEntries.filter((e) => e.domain === "general")
  );

  // Priority focus: high priority or overdue active tasks (max 5)
  const priorityFocus = tasks
    .filter((t) => t.status === "not_started" || t.status === "in_progress")
    .map((t) => {
      const overdue = isTaskOverdue(t, now);
      const effective = getEffectivePriority(t);
      const score = (overdue ? 100 : 0) + (effective === "high" ? 50 : effective === "medium" ? 20 : 0);
      const reason =
        t.priority_reason ??
        (overdue
          ? "Overdue: past due date"
          : effective === "high"
            ? "High priority focus item"
            : t.due_at
              ? "Upcoming deadline"
              : "Active task");
      return { task: t, score, reason, overdue, effectivePriority: effective };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const nextActivity =
    todayEntries.find(
      (e) =>
        (e.status === "scheduled" || e.status === "in_progress") &&
        new Date(e.ends_at).getTime() > now.getTime()
    ) ?? null;

  const freeMinutesUntilNext =
    nextActivity && new Date(nextActivity.starts_at).getTime() > now.getTime()
      ? Math.round(
          (new Date(nextActivity.starts_at).getTime() - now.getTime()) / 60000
        )
      : null;

  return {
    today_summary: {
      planned_items:
        academicMetrics.open_count +
        generalMetrics.open_count +
        todayEntries.length,
      completed_items:
        academicMetrics.completed_count + generalMetrics.completed_count,
      pending_items: academicMetrics.open_count + generalMetrics.open_count,
      overdue_items:
        academicMetrics.overdue_count + generalMetrics.overdue_count,
      planned_minutes:
        academicMetrics.planned_minutes + generalMetrics.planned_minutes,
      completed_minutes:
        academicMetrics.completed_minutes + generalMetrics.completed_minutes,
    },
    academic: academicMetrics,
    general: generalMetrics,
    agenda: todayEntries,
    priority_focus: priorityFocus,
    next_activity: nextActivity,
    free_minutes_until_next: freeMinutesUntilNext,
    missed_sessions: todayEntries.filter((e) => e.status === "missed"),
  };
}
