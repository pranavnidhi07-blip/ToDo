import { requirePageUser } from "@/lib/auth/session";
import { HistoryWorkspace } from "@/features/history/HistoryWorkspace";
import type { ScheduleEntryRecord, TaskRecord } from "@/types/domain";

export default async function HistoryPage() {
  const { supabase, user } = await requirePageUser("/history");
  const nowIso = new Date().toISOString();

  const [tasksRes, entriesRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .in("status", ["completed", "skipped", "cancelled"])
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("schedule_entries")
      .select("*")
      .eq("user_id", user.id)
      .or(`ends_at.lt.${nowIso},status.in.(completed,missed,skipped,cancelled)`)
      .order("ends_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <HistoryWorkspace
      tasks={(tasksRes.data ?? []) as TaskRecord[]}
      pastEntries={(entriesRes.data ?? []) as ScheduleEntryRecord[]}
    />
  );
}
