import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const unsubscribeSchema = z.object({
  subscription_id: z.string().uuid().optional(),
  endpoint: z.string().url().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = unsubscribeSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    let query = supabase
      .from("notification_subscriptions")
      .update({ disabled_at: new Date().toISOString() })
      .eq("user_id", user.id);

    if (parsed.data.subscription_id) {
      query = query.eq("id", parsed.data.subscription_id);
    } else if (parsed.data.endpoint) {
      query = query.eq("endpoint", parsed.data.endpoint);
    } else {
      return jsonError(400, "MISSING_TARGET", "Provide subscription_id or endpoint.");
    }

    const { data, error } = await query.select("id, disabled_at");
    if (error) throw error;

    return jsonOk({ disabled: data ?? [] });
  } catch (err) {
    return unexpectedErrorResponse("POST /api/push/unsubscribe", err);
  }
}
