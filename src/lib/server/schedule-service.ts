import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import {
  createScheduleEntrySchema,
  updateScheduleEntrySchema,
} from "@/lib/validation/schemas";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import type { ScheduleEntryRecord } from "@/types/domain";

export type CreateScheduleEntryInput = z.infer<typeof createScheduleEntrySchema>;
export type UpdateScheduleEntryInput = z.infer<typeof updateScheduleEntrySchema>;

async function findOverlaps(
  supabase: SupabaseClient,
  userId: string,
  startsAt: string,
  endsAt: string,
  excludeId?: string
): Promise<string[]> {
  let query = supabase
    .from("schedule_entries")
    .select("id")
    .eq("user_id", userId)
    .in("status", ["scheduled", "in_progress"])
    .lt("starts_at", endsAt)
    .gt("ends_at", startsAt);

  if (excludeId) {
    query = query.neq("id", excludeId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => row.id as string);
}

export async function listScheduleEntries(
  supabase: SupabaseClient,
  userId: string,
  filters: {
    start?: string;
    end?: string;
    domain?: "academic" | "general";
    kind?: string;
    includePast?: boolean;
  }
) {
  let query = supabase
    .from("schedule_entries")
    .select("*, task:tasks(id, title, status, priority_override, priority_suggested, due_at)")
    .eq("user_id", userId);

  if (filters.start) {
    query = query.gt("ends_at", filters.start);
  }
  if (filters.end) {
    query = query.lt("starts_at", filters.end);
  }
  if (filters.domain) {
    query = query.eq("domain", filters.domain);
  }
  if (filters.kind) {
    query = query.eq("kind", filters.kind);
  }
  if (!filters.includePast) {
    query = query.not("status", "in", "(cancelled,archived)");
  }

  const { data, error } = await query.order("starts_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ScheduleEntryRecord[];
}

export async function createScheduleEntry(
  supabase: SupabaseClient,
  userId: string,
  input: CreateScheduleEntryInput
) {
  // TASK-10: Creating a scheduled activity with "Create task" enabled creates both in one DB transaction.
  if (input.create_task && !input.task_id) {
    const { data, error } = await supabase.rpc("create_task_with_schedule", {
      p_domain: input.domain,
      p_title: input.title,
      p_description: input.location_notes ?? null,
      p_category: input.kind,
      p_priority_override: input.task_priority_override ?? null,
      p_due_at: input.task_due_at ?? null,
      p_estimated_minutes: Math.max(
        1,
        Math.round(
          (new Date(input.ends_at).getTime() - new Date(input.starts_at).getTime()) / 60000
        )
      ),
      p_source: "schedule",
      p_starts_at: input.starts_at,
      p_ends_at: input.ends_at,
      p_timezone: input.timezone,
      p_kind: input.kind,
      p_allow_overlap: input.allow_overlap,
    });

    if (error) {
      if (error.message?.startsWith("SCHEDULE_CONFLICT:")) {
        const ids = error.message
          .replace("SCHEDULE_CONFLICT:", "")
          .split(",")
          .filter(Boolean);
        throw new DomainConflictError(
          "This schedule slot overlaps with an existing entry.",
          ids
        );
      }
      throw error;
    }

    return data;
  }

  if (!input.allow_overlap) {
    const conflicts = await findOverlaps(supabase, userId, input.starts_at, input.ends_at);
    if (conflicts.length > 0) {
      throw new DomainConflictError(
        "This schedule slot overlaps with an existing entry.",
        conflicts
      );
    }
  }

  if (input.task_id) {
    const { data: task } = await supabase
      .from("tasks")
      .select("id")
      .eq("id", input.task_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!task) {
      throw new DomainNotFoundError("Linked task not found.");
    }
  }

  const { data, error } = await supabase
    .from("schedule_entries")
    .insert({
      user_id: userId,
      task_id: input.task_id ?? null,
      title: input.title,
      kind: input.kind,
      domain: input.domain,
      location_notes: input.location_notes ?? null,
      starts_at: input.starts_at,
      ends_at: input.ends_at,
      timezone: input.timezone,
      source: input.task_id ? "task" : "manual",
    })
    .select("*")
    .single();

  if (error) throw error;
  return { schedule_entry: data as ScheduleEntryRecord };
}

export async function updateScheduleEntry(
  supabase: SupabaseClient,
  userId: string,
  entryId: string,
  input: UpdateScheduleEntryInput
) {
  const { data: existing, error: fetchError } = await supabase
    .from("schedule_entries")
    .select("*")
    .eq("id", entryId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!existing) throw new DomainNotFoundError("Schedule entry not found.");

  const nextStart = input.starts_at ?? (existing.starts_at as string);
  const nextEnd = input.ends_at ?? (existing.ends_at as string);

  if (new Date(nextEnd) <= new Date(nextStart)) {
    throw new DomainConflictError("End time must be after start time.");
  }

  if ((input.starts_at || input.ends_at) && !input.allow_overlap) {
    const conflicts = await findOverlaps(supabase, userId, nextStart, nextEnd, entryId);
    if (conflicts.length > 0) {
      throw new DomainConflictError(
        "Updated schedule slot overlaps with an existing entry.",
        conflicts
      );
    }
  }

  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.kind !== undefined) patch.kind = input.kind;
  if (input.domain !== undefined) patch.domain = input.domain;
  if (input.location_notes !== undefined) patch.location_notes = input.location_notes;
  if (input.starts_at !== undefined) patch.starts_at = input.starts_at;
  if (input.ends_at !== undefined) patch.ends_at = input.ends_at;
  if (input.status !== undefined) patch.status = input.status;
  if (input.timezone !== undefined) patch.timezone = input.timezone;

  const { data: updated, error: updateError } = await supabase
    .from("schedule_entries")
    .update(patch)
    .eq("id", entryId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (updateError) throw updateError;

  // TASK-09: Never silently update task due_at when editing a schedule entry; require explicit confirmation.
  if (
    input.confirm_task_due_at_update &&
    input.new_task_due_at !== undefined &&
    existing.task_id
  ) {
    await supabase
      .from("tasks")
      .update({ due_at: input.new_task_due_at })
      .eq("id", existing.task_id)
      .eq("user_id", userId);
  }

  return updated as ScheduleEntryRecord;
}

export async function deleteScheduleEntry(
  supabase: SupabaseClient,
  userId: string,
  entryId: string
) {
  const { data, error } = await supabase
    .from("schedule_entries")
    .delete()
    .eq("id", entryId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new DomainNotFoundError("Schedule entry not found.");
  return data;
}
