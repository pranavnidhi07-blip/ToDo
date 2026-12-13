import { requireApiUser } from "@/lib/auth/session";
import { dispatchDueNotifications } from "@/lib/notifications/push-service";
import { jsonError, jsonOk, unexpectedErrorResponse } from "@/lib/server/api-response";
import { checkRateLimit } from "@/lib/server/rate-limit";

export async function POST() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const rl = checkRateLimit(`test-notif:${user.id}`, 5, 60_000);
    if (!rl.allowed) {
      return jsonError(429, "RATE_LIMITED", "Too many test notifications. Please wait a minute.");
    }

    const { data: reminder, error } = await supabase
      .from("reminders")
      .insert({
        user_id: user.id,
        title: "ToDo Test Notification — Push delivery check",
        domain: "general",
        fire_at: new Date().toISOString(),
        channel_preferences: { in_app: true, push: true },
        status: "pending",
      })
      .select("*")
      .single();

    if (error) throw error;

    let dispatchSummary = null;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      dispatchSummary = await dispatchDueNotifications(10);
    }

    return jsonOk({ reminder, dispatch: dispatchSummary }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/notifications/test", err);
  }
}
