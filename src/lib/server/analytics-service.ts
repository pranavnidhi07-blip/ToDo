import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ProjectCourseRecord,
  ScheduleEntryRecord,
  SubjectRecord,
  TaskRecord,
} from "@/types/domain";

export interface DomainAnalyticsSummary {
  completed_tasks: number;
  open_tasks: number;
  skipped_tasks: number;
  cancelled_tasks: number;
  completion_numerator: number;
  completion_denominator: number;
  completion_percent: number | null;
  completion_definition: string;
  completed_minutes: number;
  missed_sessions: number;
}

export interface SeparateAnalyticsReport {
  range_days: number;
  academic: DomainAnalyticsSummary & {
    subjects_count: number;
    topics_completed: number;
    topics_total: number;
    exam_readiness_percent: number | null;
  };
  general: DomainAnalyticsSummary & {
    projects_count: number;
    problems_solved_total: number;
    lessons_completed_total: number;
    routine_completed_sessions: number;
  };
}

function summarizeDomain(
  tasks: TaskRecord[],
  entries: ScheduleEntryRecord[]
): DomainAnalyticsSummary {
  const completed = tasks.filter((t) => t.status === "completed").length;
  const open = tasks.filter(
    (t) => t.status === "not_started" || t.status === "in_progress"
  ).length;
  const skipped = tasks.filter((t) => t.status === "skipped").length;
  const cancelled = tasks.filter((t) => t.status === "cancelled").length;

  // SDD 14.1: Exclude cancelled tasks from completion denominators; skipped is NOT counted as completed.
  const denominator = completed + open + skipped;
  const percent =
    denominator > 0 ? Math.round((completed / denominator) * 100) : null;

  const completedMinutes = entries
    .filter((e) => e.status === "completed")
    .reduce(
      (sum, e) =>
        sum +
        Math.max(
          0,
          Math.round(
            (new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime()) /
              60000
          )
        ),
      0
    );

  const missedSessions = entries.filter((e) => e.status === "missed").length;

  return {
    completed_tasks: completed,
    open_tasks: open,
    skipped_tasks: skipped,
    cancelled_tasks: cancelled,
    completion_numerator: completed,
    completion_denominator: denominator,
    completion_percent: percent,
    completion_definition:
      "Completed tasks divided by active + completed + skipped tasks (cancelled tasks excluded).",
    completed_minutes: completedMinutes,
    missed_sessions: missedSessions,
  };
}

/**
 * Computes strictly separate Academic and General analytics (SDD 4.2, 14.1).
 * Never returns a single blended Academic+General progress percentage.
 */
export function computeSeparateAnalytics(params: {
  tasks: TaskRecord[];
  entries: ScheduleEntryRecord[];
  subjects: SubjectRecord[];
  projects: ProjectCourseRecord[];
  rangeDays: number;
}): SeparateAnalyticsReport {
  const academicTasks = params.tasks.filter((t) => t.domain === "academic");
  const generalTasks = params.tasks.filter((t) => t.domain === "general");
  const academicEntries = params.entries.filter((e) => e.domain === "academic");
  const generalEntries = params.entries.filter((e) => e.domain === "general");

  const academicBase = summarizeDomain(academicTasks, academicEntries);
  const generalBase = summarizeDomain(generalTasks, generalEntries);

  const allTopics = params.subjects.flatMap((s) =>
    (s.modules ?? []).flatMap((m) => m.topics ?? [])
  );
  const topicsCompleted = allTopics.filter((t) => t.status === "completed").length;
  const examReadinessPercent =
    allTopics.length > 0
      ? Math.round((topicsCompleted / allTopics.length) * 100)
      : null;

  const problemsTotal = params.projects.reduce(
    (s, p) => s + (p.problems_solved_count || 0),
    0
  );
  const lessonsTotal = params.projects.reduce(
    (s, p) => s + (p.lessons_completed_count || 0),
    0
  );
  const routineCompleted = generalEntries.filter(
    (e) => e.kind === "routine" && e.status === "completed"
  ).length;

  return {
    range_days: params.rangeDays,
    academic: {
      ...academicBase,
      subjects_count: params.subjects.length,
      topics_completed: topicsCompleted,
      topics_total: allTopics.length,
      exam_readiness_percent: examReadinessPercent,
    },
    general: {
      ...generalBase,
      projects_count: params.projects.length,
      problems_solved_total: problemsTotal,
      lessons_completed_total: lessonsTotal,
      routine_completed_sessions: routineCompleted,
    },
  };
}

export async function loadAnalyticsReport(
  supabase: SupabaseClient,
  userId: string,
  rangeDays = 30
): Promise<SeparateAnalyticsReport> {
  const sinceIso = new Date(Date.now() - rangeDays * 86400000).toISOString();

  const [tasksRes, entriesRes, subjectsRes, projectsRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .gte("created_at", sinceIso),
    supabase
      .from("schedule_entries")
      .select("*")
      .eq("user_id", userId)
      .gte("starts_at", sinceIso),
    supabase
      .from("subjects")
      .select("*, modules(*, topics(*))")
      .eq("user_id", userId),
    supabase
      .from("projects_courses")
      .select("*")
      .eq("user_id", userId),
  ]);

  if (tasksRes.error) throw tasksRes.error;
  if (entriesRes.error) throw entriesRes.error;
  if (subjectsRes.error) throw subjectsRes.error;
  if (projectsRes.error) throw projectsRes.error;

  return computeSeparateAnalytics({
    tasks: (tasksRes.data ?? []) as TaskRecord[],
    entries: (entriesRes.data ?? []) as ScheduleEntryRecord[],
    subjects: (subjectsRes.data ?? []) as SubjectRecord[],
    projects: (projectsRes.data ?? []) as ProjectCourseRecord[],
    rangeDays,
  });
}
