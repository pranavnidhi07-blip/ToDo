import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const patchReminderSchema = z.object({
  status: z.enum(["pending", "snoozed", "dismissed"]).optional(),
  snoozed_until: z.string().datetime({ offset: true }).nullable().optional(),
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
    const parsed = patchReminderSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data, error } = await supabase
      .from("reminders")
      .update(parsed.data)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Reminder not found.");
    return jsonOk({ reminder: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/reminders/:id", err);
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
    const { data, error } = await supabase
      .from("reminders")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Reminder not found.");
    return jsonOk({ deleted_id: data.id });
  } catch (err) {
    return unexpectedErrorResponse("DELETE /api/reminders/:id", err);
  }
}
