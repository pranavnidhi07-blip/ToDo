import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminServiceClient } from "@/lib/auth/admin";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const deleteAccountSchema = z.object({
  confirm_phrase: z.literal("DELETE MY ACCOUNT"),
});

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = deleteAccountSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const adminClient = getAdminServiceClient();

    // Record anonymized audit trail before cascading delete (Sec 11.3)
    await adminClient.from("audit_events").insert({
      actor_user_id: null,
      action: "account_deleted",
      entity_type: "auth.users",
      entity_id: user.id,
      metadata: { self_service: true },
    });

    const { error } = await adminClient.auth.admin.deleteUser(user.id);
    if (error) throw error;

    return jsonOk({ deleted: true });
  } catch (err) {
    return unexpectedErrorResponse("DELETE /api/account", err);
  }
}
