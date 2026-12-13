import { requirePageUser } from "@/lib/auth/session";
import { loadAnalyticsReport } from "@/lib/server/analytics-service";
import { AnalyticsWorkspace } from "@/features/analytics/AnalyticsWorkspace";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { supabase, user } = await requirePageUser("/analytics");
  const sp = await searchParams;
  const days = sp.days === "1" ? 1 : sp.days === "7" ? 7 : 30;
  const report = await loadAnalyticsReport(supabase, user.id, days);

  return <AnalyticsWorkspace report={report} />;
}
