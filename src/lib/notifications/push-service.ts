import crypto from "crypto";
import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { getServerEnv } from "@/lib/env";

function getServiceSupabase() {
  const env = getServerEnv();
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for server notification dispatch.");
  }
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function configureVapid() {
  const env = getServerEnv();
  if (!env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    return false;
  }
  webpush.setVapidDetails(
    env.VAPID_SUBJECT,
    env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY
  );
  return true;
}

export function isWithinQuietHours(
  timezone: string,
  quietHours: { enabled?: boolean; start?: string; end?: string } | null | undefined,
  now: Date = new Date()
): boolean {
  if (!quietHours?.enabled || !quietHours.start || !quietHours.end) return false;
  const local = DateTime.fromJSDate(now, { zone: timezone || "UTC" });
  const currentHHmm = local.toFormat("HH:mm");
  const { start, end } = quietHours;
  if (start <= end) {
    return currentHHmm >= start && currentHHmm < end;
  }
  // Overnight quiet hours e.g. 22:00 -> 07:00
  return currentHHmm >= start || currentHHmm < end;
}

export async function dispatchDueNotifications(limit = 50) {
  const runId = crypto.randomUUID();
  const startedMs = Date.now();
  const vapidReady = configureVapid();
  const supabase = getServiceSupabase();

  const { data: outboxItems, error: claimErr } = await supabase.rpc("claim_due_reminders", {
    p_limit: limit,
  });

  if (claimErr) throw claimErr;
  const items = (outboxItems ?? []) as Array<{
    id: string;
    user_id: string;
    reminder_id: string;
    subscription_id: string;
    payload: Record<string, unknown>;
    attempts: number;
  }>;

  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const item of items) {
    if (!vapidReady) {
      await supabase
        .from("notification_outbox")
        .update({
          status: "failed",
          last_error: "VAPID credentials not configured on server.",
        })
        .eq("id", item.id);
      failed += 1;
      continue;
    }

    const [subRes, profileRes, prefRes] = await Promise.all([
      supabase
        .from("notification_subscriptions")
        .select("id, endpoint, p256dh, auth, disabled_at")
        .eq("id", item.subscription_id)
        .maybeSingle(),
      supabase.from("profiles").select("timezone").eq("id", item.user_id).maybeSingle(),
      supabase
        .from("user_preferences")
        .select("quiet_hours, notification_defaults")
        .eq("user_id", item.user_id)
        .maybeSingle(),
    ]);

    const sub = subRes.data;
    if (!sub || sub.disabled_at) {
      await supabase
        .from("notification_outbox")
        .update({ status: "failed", last_error: "Subscription disabled or missing." })
        .eq("id", item.id);
      failed += 1;
      continue;
    }

    const tz = (profileRes.data?.timezone as string | undefined) ?? "UTC";
    const qh = prefRes.data?.quiet_hours as { enabled?: boolean; start?: string; end?: string } | undefined;
    if (isWithinQuietHours(tz, qh)) {
      // Defer 30 minutes without counting as failure
      await supabase
        .from("notification_outbox")
        .update({
          status: "retrying",
          next_attempt_at: new Date(Date.now() + 30 * 60000).toISOString(),
          last_error: "Deferred by user quiet hours.",
        })
        .eq("id", item.id);
      retried += 1;
      continue;
    }

    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(item.payload)
      );

      await supabase
        .from("notification_outbox")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          attempts: item.attempts + 1,
          last_error: null,
        })
        .eq("id", item.id);
      sent += 1;
    } catch (err: unknown) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode: number }).statusCode)
          : 500;

      if (statusCode === 404 || statusCode === 410) {
        await supabase
          .from("notification_subscriptions")
          .update({ disabled_at: new Date().toISOString() })
          .eq("id", sub.id);
        await supabase
          .from("notification_outbox")
          .update({
            status: "failed",
            attempts: item.attempts + 1,
            last_error: `Subscription expired (${statusCode})`,
          })
          .eq("id", item.id);
        failed += 1;
      } else {
        const nextAttempts = item.attempts + 1;
        if (nextAttempts >= 5) {
          await supabase
            .from("notification_outbox")
            .update({
              status: "failed",
              attempts: nextAttempts,
              last_error: `Max attempts reached (${statusCode})`,
            })
            .eq("id", item.id);
          failed += 1;
        } else {
          const backoffMinutes = Math.min(60, Math.pow(2, nextAttempts));
          await supabase
            .from("notification_outbox")
            .update({
              status: "retrying",
              attempts: nextAttempts,
              next_attempt_at: new Date(Date.now() + backoffMinutes * 60000).toISOString(),
              last_error: `Transient error (${statusCode})`,
            })
            .eq("id", item.id);
          retried += 1;
        }
      }
    }
  }

  return {
    runId,
    selected: items.length,
    sent,
    retried,
    failed,
    durationMs: Date.now() - startedMs,
  };
}
