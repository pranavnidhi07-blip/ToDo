import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth/session";
import { getDashboardSummary } from "@/lib/server/dashboard-service";
import { listMissedSessionsWithProposals } from "@/lib/server/recovery-service";
import { DashboardClient } from "@/features/dashboard/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { supabase, user } = await requirePageUser("/dashboard");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, timezone, onboarding_completed_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profile && !profile.onboarding_completed_at) {
    redirect("/onboarding");
  }

  const timezone = (profile?.timezone as string) ?? "UTC";
  const displayName = (profile?.display_name as string) || user.email?.split("@")[0] || "there";
  const [summary, missedRecoveries] = await Promise.all([
    getDashboardSummary(supabase, user.id, timezone),
    listMissedSessionsWithProposals(supabase, user.id),
  ]);

  return (
    <DashboardClient
      summary={summary}
      timezone={timezone}
      displayName={displayName}
      missedRecoveries={missedRecoveries}
    />
  );
}
