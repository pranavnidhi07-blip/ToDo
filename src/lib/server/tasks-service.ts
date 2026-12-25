import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { classifyTaskText, isAllowedVisualKey } from "@/lib/scheduling/classifier";
import { computeSuggestedPriority } from "@/lib/scheduling/priority";
import {
  createTaskSchema,
  taskListQuerySchema,
  updateTaskSchema,
} from "@/lib/validation/schemas";
import type { TaskRecord } from "@/types/domain";

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;

export class DomainConflictError extends Error {
  readonly conflicts: string[];
  constructor(message: string, conflicts: string[] = []) {
    super(message);
    this.name = "DomainConflictError";
    this.conflicts = conflicts;
  }
}

export class DomainNotFoundError extends Error {
  constructor(message = "Resource not found.") {
    super(message);
    this.name = "DomainNotFoundError";
  }
}

export async function listTasks(
  supabase: SupabaseClient,
  userId: string,
  query: TaskListQuery
) {
  // Hide tasks completed over 7 days ago (archived, so still recoverable).
  await supabase
    .from("tasks")
    .update({ archived_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "completed")
    .is("archived_at", null)
    .lt("completed_at", new Date(Date.now() - 7 * 86400000).toISOString());

  let req = supabase
    .from("tasks")
    .select(
      "*, checklist_items:task_checklist_items(*), schedule_entries:schedule_entries(*)",
      { count: "exact" }
    )
    .eq("user_id", userId);

  if (!query.include_archived) {
    req = req.is("archived_at", null);
  }
  if (query.domain) {
    req = req.eq("domain", query.domain);
  }
  if (query.category) {
    req = req.eq("category", query.category);
  }
  if (query.status) {
    req = req.eq("status", query.status);
  }
  if (query.source) {
    req = req.eq("source", query.source);
  }
  if (query.priority) {
    req = req.or(
      `priority_override.eq.${query.priority},and(priority_override.is.null,priority_suggested.eq.${query.priority})`
    );
  }

  const from = (query.page - 1) * query.page_size;
  const to = from + query.page_size - 1;

  const { data, count, error } = await req
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw error;

  return {
    items: (data ?? []) as TaskRecord[],
    total: count ?? 0,
    page: query.page,
    page_size: query.page_size,
  };
}

export async function createTask(
  supabase: SupabaseClient,
  userId: string,
  input: CreateTaskInput
) {
  const classified = classifyTaskText(input.title, input.description);
  const effectiveCategory = input.category ?? classified.defaultCategory;
  const effectiveVisual =
    input.visual_key && isAllowedVisualKey(input.visual_key)
      ? input.visual_key
      : classified.visual_key;

  const computed = computeSuggestedPriority({
    dueAt: input.due_at ?? null,
    estimatedMinutes: input.estimated_minutes ?? null,
    remainingChecklistCount: input.checklist_items?.filter((i) => !i.is_done).length ?? 0,
    difficulty: input.difficulty ?? 3,
    userImportance: input.user_importance ?? "important",
    status: "not_started",
    priorityOverride: input.priority_override ?? null,
  });

  let { data, error } = await supabase.rpc("create_task_with_schedule", {
    p_domain: input.domain,
    p_title: input.title,
    p_description: input.description ?? null,
    p_category: effectiveCategory,
    p_priority_override: input.priority_override ?? null,
    p_due_at: input.due_at ?? null,
    p_estimated_minutes: input.estimated_minutes ?? null,
    p_source: input.source,
    p_starts_at: input.schedule?.starts_at ?? null,
    p_ends_at: input.schedule?.ends_at ?? null,
    p_timezone: input.schedule?.timezone ?? "UTC",
    p_kind: input.schedule?.kind ?? "task_session",
    p_allow_overlap: input.schedule?.allow_overlap ?? false,
  });

  if (error) {
    if (error.message?.startsWith("SCHEDULE_CONFLICT:")) {
      const ids = error.message
        .replace("SCHEDULE_CONFLICT:", "")
        .split(",")
        .filter(Boolean);
      throw new DomainConflictError(
        "The selected schedule slot overlaps with an existing entry.",
        ids
      );
    }
    // RPC missing or not permitted: save an unscheduled task directly.
    if (input.schedule) throw error;
    const direct = await supabase
      .from("tasks")
      .insert({ user_id: userId, domain: input.domain, title: input.title, description: input.description ?? null, category: effectiveCategory, priority_override: input.priority_override ?? null, due_at: input.due_at ?? null, estimated_minutes: input.estimated_minutes ?? null, source: input.source })
      .select("*")
      .single();
    if (direct.error) throw direct.error;
    data = { task: direct.data, schedule_entry: null };
    error = null;
  }

  const result = data as {
    task: TaskRecord;
    schedule_entry: Record<string, unknown> | null;
  };

  // Persist computed priority suggestion, reason, and P2 visual/academic links
  const { data: enrichedTask } = await supabase
    .from("tasks")
    .update({
      priority_suggested: computed.suggestedPriority,
      priority_reason: computed.reason,
      difficulty: input.difficulty ?? 3,
      user_importance: input.user_importance ?? "important",
      visual_key: effectiveVisual,
      subject_id: input.subject_id ?? null,
      module_id: input.module_id ?? null,
      topic_id: input.topic_id ?? null,
      project_course_id: input.project_course_id ?? null,
    })
    .eq("id", result.task.id)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (enrichedTask) {
    result.task = enrichedTask as TaskRecord;
  }

  if (input.checklist_items && input.checklist_items.length > 0) {
    const rows = input.checklist_items.map((item, idx) => ({
      task_id: result.task.id,
      user_id: userId,
      label: item.label,
      is_done: item.is_done,
      sort_order: idx,
    }));

    const { data: insertedItems, error: checklistError } = await supabase
      .from("task_checklist_items")
      .insert(rows)
      .select("*");

    if (checklistError) throw checklistError;
    result.task.checklist_items = insertedItems ?? [];
  }

  return result;
}

export async function updateTask(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  input: UpdateTaskInput
) {
  const payload: Record<string, unknown> = { ...input };

  if (input.status === "completed") {
    payload.completed_at = new Date().toISOString();
  } else if (input.status === "not_started" || input.status === "in_progress") {
    payload.completed_at = null;
  }

  const { data, error } = await supabase
    .from("tasks")
    .update(payload)
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("*, checklist_items:task_checklist_items(*), schedule_entries:schedule_entries(*)")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new DomainNotFoundError("Task not found.");

  // Sync linked non-terminal future schedule entries display status without erasing history (TASK-08, AC-03)
  if (input.status === "completed") {
    await supabase
      .from("schedule_entries")
      .update({ status: "completed" })
      .eq("task_id", taskId)
      .eq("user_id", userId)
      .in("status", ["scheduled", "in_progress"]);
  } else if (input.status === "cancelled") {
    await supabase
      .from("schedule_entries")
      .update({ status: "cancelled" })
      .eq("task_id", taskId)
      .eq("user_id", userId)
      .in("status", ["scheduled", "in_progress"]);
  }

  return data as TaskRecord;
}

export async function deleteTask(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  options: { confirm?: boolean; linkedAction?: "unlink" | "delete_links" } = {}
) {
  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("id")
    .eq("id", taskId)
    .eq("user_id", userId)
    .maybeSingle();

  if (taskError) throw taskError;
  if (!task) throw new DomainNotFoundError("Task not found.");

  const { data: linkedEntries, error: linkErr } = await supabase
    .from("schedule_entries")
    .select("id")
    .eq("task_id", taskId)
    .eq("user_id", userId);

  if (linkErr) throw linkErr;

  if ((linkedEntries?.length ?? 0) > 0 && !options.confirm) {
    throw new DomainConflictError(
      "Task has linked schedule entries. Confirm whether to unlink and keep them or delete them.",
      (linkedEntries ?? []).map((e) => e.id as string)
    );
  }

  const { data, error } = await supabase.rpc("delete_task_safe", {
    p_task_id: taskId,
    p_linked_action: options.linkedAction ?? "unlink",
  });

  if (error) throw error;
  return data;
}
