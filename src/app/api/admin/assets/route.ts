import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminServiceClient, requireAdminApiUser } from "@/lib/auth/admin";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const patchAssetSchema = z.object({
  key: z.string().min(1).max(40),
  is_active: z.boolean().optional(),
  label: z.string().min(1).max(60).optional(),
  emoji: z.string().min(1).max(10).optional(),
});

export async function GET() {
  try {
    const auth = await requireAdminApiUser();
    if (auth.status === 401) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    if (auth.status === 403) return jsonError(403, "FORBIDDEN", "Administrator access required.");

    const admin = getAdminServiceClient();
    const [assetsRes, auditRes] = await Promise.all([
      admin.from("curated_assets").select("*").order("key", { ascending: true }),
      admin.from("audit_events").select("*").order("created_at", { ascending: false }).limit(50),
    ]);

    if (assetsRes.error) throw assetsRes.error;
    if (auditRes.error) throw auditRes.error;

    return jsonOk({ assets: assetsRes.data ?? [], audit_events: auditRes.data ?? [] });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/admin/assets", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminApiUser();
    if (auth.status === 401) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    if (auth.status === 403) return jsonError(403, "FORBIDDEN", "Administrator access required.");

    const body = await request.json().catch(() => null);
    const parsed = patchAssetSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { key, ...patch } = parsed.data;
    const admin = getAdminServiceClient();
    const { data, error } = await admin
      .from("curated_assets")
      .update(patch)
      .eq("key", key)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Asset not found.");

    await admin.from("audit_events").insert({
      actor_user_id: auth.user.id,
      action: "admin_update_curated_asset",
      entity_type: "curated_assets",
      metadata: { key, ...patch },
    });

    return jsonOk({ asset: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/admin/assets", err);
  }
}
