import { requirePageUser } from "@/lib/auth/session";
import { loadAnalyticsReport } from "@/lib/server/analytics-service";
import { AnalyticsWorkspace } from "@/features/analytics/AnalyticsWorkspace";
import type { TaskRecord } from "@/types/domain";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { supabase, user } = await requirePageUser("/analytics");
  const sp = await searchParams;
  const days = sp.days === "1" ? 1 : sp.days === "7" ? 7 : 30;
  const sinceIso = new Date(Date.now() - days * 86400000).toISOString();

  const [report, tasksRes] = await Promise.all([
    loadAnalyticsReport(supabase, user.id, days),
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <AnalyticsWorkspace
      report={report}
      recentTasks={(tasksRes.data ?? []) as TaskRecord[]}
    />
  );
}
