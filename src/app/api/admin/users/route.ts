import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminServiceClient, requireAdminApiUser } from "@/lib/auth/admin";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const banUserSchema = z.object({
  user_id: z.string().uuid(),
  suspend: z.boolean(),
});

// Admin user account status view: exposes account metadata only, NEVER private tasks/notes (SDD 3.3)
export async function GET() {
  try {
    const auth = await requireAdminApiUser();
    if (auth.status === 401) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    if (auth.status === 403) return jsonError(403, "FORBIDDEN", "Administrator access required.");

    const admin = getAdminServiceClient();
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 50 });
    if (error) throw error;

    const safeUsers = (data.users ?? []).map((u) => ({
      id: u.id,
      email: u.email ?? null,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      banned_until: (u as { banned_until?: string | null }).banned_until ?? null,
    }));

    return jsonOk({ users: safeUsers });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/admin/users", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminApiUser();
    if (auth.status === 401) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    if (auth.status === 403) return jsonError(403, "FORBIDDEN", "Administrator access required.");

    const body = await request.json().catch(() => null);
    const parsed = banUserSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    if (parsed.data.user_id === auth.user.id) {
      return jsonError(400, "SELF_ACTION_BLOCKED", "Cannot suspend your own admin account.");
    }

    const admin = getAdminServiceClient();
    const { error } = await admin.auth.admin.updateUserById(parsed.data.user_id, {
      ban_duration: parsed.data.suspend ? "876000h" : "none",
    });
    if (error) throw error;

    await admin.from("audit_events").insert({
      actor_user_id: auth.user.id,
      action: parsed.data.suspend ? "admin_suspend_user" : "admin_restore_user",
      entity_type: "auth.users",
      entity_id: parsed.data.user_id,
      metadata: {},
    });

    return jsonOk({ updated: true });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/admin/users", err);
  }
}
