import { requirePageUser } from "@/lib/auth/session";
import { RemindersWorkspace } from "@/features/reminders/RemindersWorkspace";
import type { NotificationSubscriptionRecord, ReminderRecord } from "@/types/domain";

export default async function RemindersPage() {
  const { supabase, user } = await requirePageUser("/reminders");

  const [remRes, subRes] = await Promise.all([
    supabase
      .from("reminders")
      .select("*")
      .eq("user_id", user.id)
      .order("fire_at", { ascending: false })
      .limit(100),
    supabase
      .from("notification_subscriptions")
      .select("id, user_id, endpoint, device_label, created_at, last_seen_at, disabled_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <RemindersWorkspace
      initialReminders={(remRes.data ?? []) as ReminderRecord[]}
      initialSubscriptions={(subRes.data ?? []) as NotificationSubscriptionRecord[]}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY}
    />
  );
}
