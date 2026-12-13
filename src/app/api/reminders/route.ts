import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { createReminderSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const [remindersRes, outboxRes, subsRes] = await Promise.all([
      supabase
        .from("reminders")
        .select("*")
        .eq("user_id", user.id)
        .order("fire_at", { ascending: false })
        .limit(100),
      supabase
        .from("notification_outbox")
        .select("id, reminder_id, status, attempts, sent_at, last_error, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("notification_subscriptions")
        .select("id, device_label, created_at, last_seen_at, disabled_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    if (remindersRes.error) throw remindersRes.error;
    if (outboxRes.error) throw outboxRes.error;
    if (subsRes.error) throw subsRes.error;

    return jsonOk({
      reminders: remindersRes.data ?? [],
      outbox: outboxRes.data ?? [],
      subscriptions: subsRes.data ?? [],
    });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/reminders", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = createReminderSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data, error } = await supabase
      .from("reminders")
      .insert({
        user_id: user.id,
        task_id: parsed.data.task_id ?? null,
        schedule_entry_id: parsed.data.schedule_entry_id ?? null,
        title: parsed.data.title,
        domain: parsed.data.domain,
        fire_at: parsed.data.fire_at,
        channel_preferences: parsed.data.channel_preferences,
      })
      .select("*")
      .single();

    if (error) throw error;
    return jsonOk({ reminder: data }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/reminders", err);
  }
}
