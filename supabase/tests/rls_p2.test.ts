import "dotenv/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasCloudCreds = Boolean(supabaseUrl && anonKey && serviceRoleKey);

describe.skipIf(!hasCloudCreds)("P2 Supabase Cloud RLS & Idempotency Suite (AC-01, AC-10)", () => {
  let adminClient: SupabaseClient;
  let userAClient: SupabaseClient;
  let userBClient: SupabaseClient;
  let userAId = "";
  let userBId = "";

  const runSuffix = Date.now();
  const emailA = `p2-rls-a-${runSuffix}@example.com`;
  const emailB = `p2-rls-b-${runSuffix}@example.com`;
  const password = "P2RlsPassword!2026";

  beforeAll(async () => {
    adminClient = createClient(supabaseUrl!, serviceRoleKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const resA = await adminClient.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    if (resA.error || !resA.data.user) throw resA.error;
    userAId = resA.data.user.id;

    const resB = await adminClient.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    if (resB.error || !resB.data.user) throw resB.error;
    userBId = resB.data.user.id;

    userAClient = createClient(supabaseUrl!, anonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    userBClient = createClient(supabaseUrl!, anonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    await userAClient.auth.signInWithPassword({ email: emailA, password });
    await userBClient.auth.signInWithPassword({ email: emailB, password });
  });

  afterAll(async () => {
    if (!adminClient) return;
    if (userAId) await adminClient.auth.admin.deleteUser(userAId);
    if (userBId) await adminClient.auth.admin.deleteUser(userBId);
  });

  it("creates 5 default modules atomically and isolates subjects/modules across users", async () => {
    const { data, error } = await userBClient.rpc("create_subject_with_modules", {
      p_name: "Database Systems",
    });
    expect(error).toBeNull();
    const result = data as { subject: { id: string }; modules: Array<{ id: string }> };
    expect(result.modules).toHaveLength(5);

    const { data: crossSubject } = await userAClient
      .from("subjects")
      .select("*")
      .eq("id", result.subject.id)
      .maybeSingle();
    expect(crossSubject).toBeNull();
  });

  it("prevents duplicate outbox items when claim_due_reminders runs repeatedly (AC-10)", async () => {
    const { data: sub } = await userAClient
      .from("notification_subscriptions")
      .insert({
        user_id: userAId,
        endpoint: `https://push.example.com/${runSuffix}`,
        p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7Dk",
        auth: "tBHItJI5svbpez7KI4CCXg",
      })
      .select("id")
      .single();

    const { data: rem } = await userAClient
      .from("reminders")
      .insert({
        user_id: userAId,
        title: "Idempotency Check Reminder",
        domain: "general",
        fire_at: new Date(Date.now() - 60_000).toISOString(),
      })
      .select("id")
      .single();

    expect(sub?.id).toBeTruthy();
    expect(rem?.id).toBeTruthy();

    await adminClient.rpc("claim_due_reminders", { p_limit: 50 });
    await adminClient.rpc("claim_due_reminders", { p_limit: 50 });

    const { data: outboxRows } = await adminClient
      .from("notification_outbox")
      .select("id")
      .eq("reminder_id", rem!.id)
      .eq("subscription_id", sub!.id);

    expect(outboxRows).toHaveLength(1);
  });
});
