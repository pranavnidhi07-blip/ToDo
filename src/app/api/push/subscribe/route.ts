import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { pushSubscribeSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = pushSubscribeSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data, error } = await supabase
      .from("notification_subscriptions")
      .upsert(
        {
          user_id: user.id,
          endpoint: parsed.data.endpoint,
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
          device_label: parsed.data.device_label,
          last_seen_at: new Date().toISOString(),
          disabled_at: null,
        },
        { onConflict: "user_id,endpoint" }
      )
      .select("id, device_label, created_at, last_seen_at, disabled_at")
      .single();

    if (error) throw error;
    return jsonOk({ subscription: data }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/push/subscribe", err);
  }
}
