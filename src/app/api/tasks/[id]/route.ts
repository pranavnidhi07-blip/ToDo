import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import {
  deleteTask,
  DomainConflictError,
  DomainNotFoundError,
  updateTask,
} from "@/lib/server/tasks-service";
import { updateTaskSchema } from "@/lib/validation/schemas";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) {
      return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return jsonError(400, "INVALID_ID", "Invalid task ID.");
    }

    const { data, error } = await supabase
      .from("tasks")
      .select("*, checklist_items:task_checklist_items(*), schedule_entries:schedule_entries(*)")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      // Privacy-preserving 404 (AC-01)
      return jsonError(404, "NOT_FOUND", "Task not found.");
    }

    return jsonOk({ task: data });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/tasks/:id", err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) {
      return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return jsonError(400, "INVALID_ID", "Invalid task ID.");
    }

    const body = await request.json().catch(() => null);
    if (!body) {
      return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }

    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const updated = await updateTask(supabase, user.id, id, parsed.data);
    return jsonOk({ task: updated });
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    return unexpectedErrorResponse("PATCH /api/tasks/:id", err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) {
      return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return jsonError(400, "INVALID_ID", "Invalid task ID.");
    }

    const confirm = request.nextUrl.searchParams.get("confirm") === "true";
    const linkedActionParam = request.nextUrl.searchParams.get("linked_action");
    const linkedAction =
      linkedActionParam === "delete_links" ? "delete_links" : "unlink";

    const result = await deleteTask(supabase, user.id, id, {
      confirm,
      linkedAction,
    });
    return jsonOk(result);
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    if (err instanceof DomainConflictError) {
      return jsonError(409, "LINKED_RECORDS_EXIST", err.message, {
        conflicts: err.conflicts,
      });
    }
    return unexpectedErrorResponse("DELETE /api/tasks/:id", err);
  }
}
