import "dotenv/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasCloudCreds = Boolean(supabaseUrl && anonKey && serviceRoleKey);

describe.skipIf(!hasCloudCreds)("P3 Supabase Cloud RLS, Exam Plan & Retention Safety Suite (AC-13)", () => {
  let adminClient: SupabaseClient;
  let userAClient: SupabaseClient;
  let userBClient: SupabaseClient;
  let userAId = "";
  let userBId = "";

  const runSuffix = Date.now();
  const emailA = `p3-rls-a-${runSuffix}@example.com`;
  const emailB = `p3-rls-b-${runSuffix}@example.com`;
  const password = "P3RlsPassword!2026";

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

  it("isolates study_plans across users", async () => {
    const { data: subjData } = await userBClient.rpc("create_subject_with_modules", {
      p_name: "Physics",
    });
    const subjectId = (subjData as { subject: { id: string } }).subject.id;

    const { data: planB, error: planErr } = await userBClient
      .from("study_plans")
      .insert({ user_id: userBId, subject_id: subjectId })
      .select("id")
      .single();
    expect(planErr).toBeNull();

    const { data: readByA } = await userAClient
      .from("study_plans")
      .select("id")
      .eq("id", planB!.id)
      .maybeSingle();
    expect(readByA).toBeNull();
  });

  it("retention cleanup only deletes eligible terminal history and preserves active templates & future events (AC-13)", async () => {
    // 1. Set 7-day retention on tasks and events for User A
    await userAClient
      .from("user_preferences")
      .update({
        retention_rules: {
          tasks: "7",
          events: "7",
          reminders: "never",
          study_sessions: "7",
          academic_history: "7",
          general_history: "7",
        },
      })
      .eq("user_id", userAId);

    // 2. Create one old completed task (30 days ago) and one open task (created 30 days ago)
    const oldDate = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data: oldCompleted } = await userAClient
      .from("tasks")
      .insert({
        user_id: userAId,
        domain: "general",
        title: "Old Completed Task",
        status: "completed",
        completed_at: oldDate,
      })
      .select("id")
      .single();

    const { data: openTask } = await userAClient
      .from("tasks")
      .insert({
        user_id: userAId,
        domain: "general",
        title: "Still Open Task",
        status: "not_started",
      })
      .select("id")
      .single();

    // 3. Create one active recurring template & one future event
    const { data: tpl } = await userAClient
      .from("schedule_templates")
      .insert({
        user_id: userAId,
        title: "Durable Morning Routine",
        domain: "general",
        recurrence_rule: "FREQ=DAILY",
        weekdays: [1, 2, 3, 4, 5],
        local_start_time: "08:00:00",
        local_end_time: "08:30:00",
        timezone: "UTC",
      })
      .select("id")
      .single();

    const futureStart = new Date(Date.now() + 3 * 86400000).toISOString();
    const futureEnd = new Date(Date.now() + 3 * 86400000 + 3600000).toISOString();
    const { data: futureEntry } = await userAClient
      .from("schedule_entries")
      .insert({
        user_id: userAId,
        title: "Future Lecture",
        kind: "lecture",
        domain: "academic",
        starts_at: futureStart,
        ends_at: futureEnd,
      })
      .select("id")
      .single();

    // 4. Execute retention cleanup
    const { data: cleanupRes, error: cleanupErr } = await userAClient.rpc(
      "run_history_retention_cleanup",
      { p_dry_run: false }
    );
    expect(cleanupErr).toBeNull();
    expect((cleanupRes as { eligible_tasks: number }).eligible_tasks).toBe(1);

    // Verify oldCompleted deleted, while openTask, tpl, and futureEntry remain intact
    const { data: checkOld } = await userAClient
      .from("tasks")
      .select("id")
      .eq("id", oldCompleted!.id)
      .maybeSingle();
    const { data: checkOpen } = await userAClient
      .from("tasks")
      .select("id")
      .eq("id", openTask!.id)
      .maybeSingle();
    const { data: checkTpl } = await userAClient
      .from("schedule_templates")
      .select("id")
      .eq("id", tpl!.id)
      .maybeSingle();
    const { data: checkFuture } = await userAClient
      .from("schedule_entries")
      .select("id")
      .eq("id", futureEntry!.id)
      .maybeSingle();

    expect(checkOld).toBeNull();
    expect(checkOpen?.id).toBe(openTask!.id);
    expect(checkTpl?.id).toBe(tpl!.id);
    expect(checkFuture?.id).toBe(futureEntry!.id);
  });
});
