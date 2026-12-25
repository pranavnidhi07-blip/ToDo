import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminServiceClient, requireAdminApiUser } from "@/lib/auth/admin";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const patchTemplateSchema = z.object({
  id: z.string().uuid(),
  is_published: z.boolean().optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().min(1).max(500).optional(),
});

export async function GET() {
  try {
    const auth = await requireAdminApiUser();
    if (auth.status === 401) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    if (auth.status === 403) return jsonError(403, "FORBIDDEN", "Administrator access required.");

    const admin = getAdminServiceClient();
    const { data, error } = await admin
      .from("routine_templates_catalog")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) throw error;
    return jsonOk({ templates: data ?? [] });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/admin/templates", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminApiUser();
    if (auth.status === 401) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    if (auth.status === 403) return jsonError(403, "FORBIDDEN", "Administrator access required.");

    const body = await request.json().catch(() => null);
    const parsed = patchTemplateSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { id, ...patch } = parsed.data;
    const admin = getAdminServiceClient();
    const { data, error } = await admin
      .from("routine_templates_catalog")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Catalog template not found.");

    await admin.from("audit_events").insert({
      actor_user_id: auth.user.id,
      action: "admin_update_routine_template",
      entity_type: "routine_templates_catalog",
      entity_id: id,
      metadata: patch,
    });

    return jsonOk({ template: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/admin/templates", err);
  }
}
