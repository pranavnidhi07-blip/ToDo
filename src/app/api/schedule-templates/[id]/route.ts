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
  applyOccurrenceException,
  toggleTemplatePause,
} from "@/lib/server/routines-service";
import { DomainNotFoundError } from "@/lib/server/tasks-service";
import { templateOccurrenceExceptionSchema } from "@/lib/validation/schemas";

const patchTemplateSchema = z.object({
  is_paused: z.boolean().optional(),
  is_active: z.boolean().optional(),
  title: z.string().trim().min(1).max(240).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchTemplateSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    if (parsed.data.is_paused !== undefined && Object.keys(parsed.data).length === 1) {
      const updated = await toggleTemplatePause(
        supabase,
        user.id,
        id,
        parsed.data.is_paused
      );
      return jsonOk({ template: updated });
    }

    const { data, error } = await supabase
      .from("schedule_templates")
      .update(parsed.data)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Schedule template not found.");
    return jsonOk({ template: data });
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    return unexpectedErrorResponse("PATCH /api/schedule-templates/:id", err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = templateOccurrenceExceptionSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const entry = await applyOccurrenceException(supabase, user.id, id, parsed.data);
    return jsonOk({ schedule_entry: entry });
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    return unexpectedErrorResponse("POST /api/schedule-templates/:id", err);
  }
}
