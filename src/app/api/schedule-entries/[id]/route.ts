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
  deleteScheduleEntry,
  updateScheduleEntry,
} from "@/lib/server/schedule-service";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import { updateScheduleEntrySchema } from "@/lib/validation/schemas";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return jsonError(400, "INVALID_ID", "Invalid schedule entry ID.");
    }

    const body = await request.json().catch(() => null);
    if (!body) return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");

    const parsed = updateScheduleEntrySchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const updated = await updateScheduleEntry(supabase, user.id, id, parsed.data);
    return jsonOk({ schedule_entry: updated });
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    if (err instanceof DomainConflictError) {
      return jsonError(409, "SCHEDULE_CONFLICT", err.message, {
        conflicts: err.conflicts,
      });
    }
    return unexpectedErrorResponse("PATCH /api/schedule-entries/:id", err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return jsonError(400, "INVALID_ID", "Invalid schedule entry ID.");
    }

    const deleted = await deleteScheduleEntry(supabase, user.id, id);
    return jsonOk({ deleted_id: deleted.id });
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    return unexpectedErrorResponse("DELETE /api/schedule-entries/:id", err);
  }
}
