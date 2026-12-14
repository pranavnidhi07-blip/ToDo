import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { buildRecoveryProposals } from "@/lib/scheduling/recovery";
import { recoveryApplySchema } from "@/lib/validation/schemas";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import type { ScheduleEntryRecord } from "@/types/domain";

export async function listMissedSessionsWithProposals(
  supabase: SupabaseClient,
  userId: string
) {
  const now = new Date();
  const nowIso = now.toISOString();

  // Promote elapsed scheduled task/study sessions to 'missed' without moving or deleting them (Sec 5.10, AC-08)
  const { error: promoteErr } = await supabase
    .from("schedule_entries")
    .update({ status: "missed" })
    .eq("user_id", userId)
    .eq("status", "scheduled")
    .in("kind", ["task_session", "study", "practice", "revision", "mock_test"])
    .lt("ends_at", nowIso);

  if (promoteErr) {
    console.error("listMissedSessionsWithProposals promote error:", promoteErr.code, promoteErr.message);
  }

  const [missedRes, upcomingRes] = await Promise.all([
    supabase
      .from("schedule_entries")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "missed")
      .order("starts_at", { ascending: false })
      .limit(20),
    supabase
      .from("schedule_entries")
      .select("starts_at, ends_at, status")
      .eq("user_id", userId)
      .in("status", ["scheduled", "in_progress"])
      .gte("ends_at", nowIso),
  ]);

  if (missedRes.error) {
    console.error("listMissedSessionsWithProposals missed query error:", missedRes.error.code, missedRes.error.message);
    return [];
  }
  if (upcomingRes.error) {
    console.error("listMissedSessionsWithProposals upcoming query error:", upcomingRes.error.code, upcomingRes.error.message);
  }

  const missed = (missedRes.data ?? []) as ScheduleEntryRecord[];
  const fixed = (upcomingRes.data ?? []) as Array<
    Pick<ScheduleEntryRecord, "starts_at" | "ends_at" | "status">
  >;

  return missed.map((entry) => ({
    entry,
    proposals: buildRecoveryProposals(entry, fixed, now),
  }));
}

export async function applyMissedRecovery(
  supabase: SupabaseClient,
  userId: string,
  input: z.infer<typeof recoveryApplySchema>
) {
  const { data: entry, error: fetchErr } = await supabase
    .from("schedule_entries")
    .select("*")
    .eq("id", input.entry_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!entry) throw new DomainNotFoundError("Schedule entry not found.");

  if (input.action === "keep_pending") {
    return { status: "kept_pending", entry };
  }

  if (input.action === "skip") {
    const { data: updated, error } = await supabase
      .from("schedule_entries")
      .update({ status: "skipped" })
      .eq("id", entry.id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return { status: "skipped", entry: updated };
  }

  if (!input.slots || input.slots.length === 0) {
    throw new DomainConflictError("At least one target slot is required to reschedule.");
  }

  // Mark original missed slot preserved in history, or update when single slot chosen?
  // SDD 5.10: "preserve its original scheduled time and status" -> create recovery session(s) and mark original archived/recovered!
  const newRows = input.slots.map((slot) => ({
    user_id: userId,
    task_id: entry.task_id,
    title: entry.title,
    kind: entry.kind,
    domain: entry.domain,
    starts_at: slot.starts_at,
    ends_at: slot.ends_at,
    timezone: entry.timezone,
    status: "scheduled" as const,
    source: "recovery" as const,
  }));

  const { data: created, error: insErr } = await supabase
    .from("schedule_entries")
    .insert(newRows)
    .select("*");
  if (insErr) throw insErr;

  await supabase
    .from("schedule_entries")
    .update({ status: "skipped" })
    .eq("id", entry.id)
    .eq("user_id", userId);

  return { status: "recovered", created_entries: created ?? [] };
}
