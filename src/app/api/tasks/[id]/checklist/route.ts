import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const createChecklistSchema = z.object({
  label: z.string().trim().min(1).max(240),
  sort_order: z.number().int().min(0).default(0),
});

const patchChecklistSchema = z.object({
  item_id: z.string().uuid(),
  is_done: z.boolean().optional(),
  label: z.string().trim().min(1).max(240).optional(),
  sort_order: z.number().int().min(0).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id: taskId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = createChecklistSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data: task } = await supabase
      .from("tasks")
      .select("id")
      .eq("id", taskId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!task) return jsonError(404, "NOT_FOUND", "Task not found.");

    const { data, error } = await supabase
      .from("task_checklist_items")
      .insert({
        task_id: taskId,
        user_id: user.id,
        label: parsed.data.label,
        sort_order: parsed.data.sort_order,
      })
      .select("*")
      .single();

    if (error) throw error;
    return jsonOk({ item: data }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/tasks/:id/checklist", err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id: taskId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchChecklistSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { item_id, ...patch } = parsed.data;
    const { data, error } = await supabase
      .from("task_checklist_items")
      .update(patch)
      .eq("id", item_id)
      .eq("task_id", taskId)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Checklist item not found.");

    return jsonOk({ item: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/tasks/:id/checklist", err);
  }
}
