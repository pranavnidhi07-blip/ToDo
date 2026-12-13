import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { createModule, deleteModuleSafe } from "@/lib/server/academic-service";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import { createModuleSchema } from "@/lib/validation/schemas";

const patchModuleSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(160).optional(),
  status: z.enum(["not_started", "in_progress", "completed"]).optional(),
  sort_order: z.number().int().min(0).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = createModuleSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const mod = await createModule(supabase, user.id, parsed.data);
    return jsonOk({ module: mod }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/academic/modules", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = patchModuleSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { id, ...patch } = parsed.data;
    const { data, error } = await supabase
      .from("modules")
      .update(patch)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Module not found.");
    return jsonOk({ module: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/academic/modules", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const id = request.nextUrl.searchParams.get("id");
    if (!id) return jsonError(400, "INVALID_ID", "Module id is required.");
    const confirm = request.nextUrl.searchParams.get("confirm") === "true";

    const res = await deleteModuleSafe(supabase, user.id, id, confirm);
    return jsonOk(res);
  } catch (err) {
    if (err instanceof DomainConflictError) {
      return jsonError(409, "PROGRESS_CONFIRM_REQUIRED", err.message, {
        conflicts: err.conflicts,
      });
    }
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    return unexpectedErrorResponse("DELETE /api/academic/modules", err);
  }
}
