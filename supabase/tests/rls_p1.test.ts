import "dotenv/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasCloudCreds = Boolean(supabaseUrl && anonKey && serviceRoleKey);

describe.skipIf(!hasCloudCreds)("P1 Supabase Cloud RLS Allow/Deny Suite (AC-01 & AC-02)", () => {
  let adminClient: SupabaseClient;
  let userAClient: SupabaseClient;
  let userBClient: SupabaseClient;
  let userAId = "";
  let userBId = "";

  const runSuffix = Date.now();
  const emailA = `rls-user-a-${runSuffix}@example.com`;
  const emailB = `rls-user-b-${runSuffix}@example.com`;
  const password = "RlsTestPassword!2026";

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

  it("isolates profiles (including gender & onboarding_step) and user_preferences between User A and User B", async () => {
    const { error: updateOwnErr } = await userAClient
      .from("profiles")
      .update({ gender: "male", onboarding_step: 4 })
      .eq("id", userAId);
    expect(updateOwnErr).toBeNull();

    const { data: ownProfile } = await userAClient
      .from("profiles")
      .select("id, gender, onboarding_step")
      .eq("id", userAId)
      .single();
    expect(ownProfile?.id).toBe(userAId);
    expect(ownProfile?.gender).toBe("male");
    expect(ownProfile?.onboarding_step).toBe(4);

    const { data: crossProfile } = await userAClient
      .from("profiles")
      .select("id")
      .eq("id", userBId)
      .maybeSingle();
    expect(crossProfile).toBeNull();

    const { error: crossPrefInsert } = await userAClient
      .from("user_preferences")
      .insert({ user_id: userBId, display_mode: "night" });
    expect(crossPrefInsert).not.toBeNull();
  });

  it("isolates tasks, checklist items, and schedule entries & verifies atomic RPC (AC-01, AC-02)", async () => {
    // User B creates task + schedule atomically
    const { data: rpcB, error: rpcErr } = await userBClient.rpc("create_task_with_schedule", {
      p_domain: "academic",
      p_title: "User B Secret Exam Prep",
      p_starts_at: "2026-12-20T10:00:00Z",
      p_ends_at: "2026-12-20T11:00:00Z",
      p_timezone: "Asia/Kolkata",
    });
    expect(rpcErr).toBeNull();
    const taskBId = (rpcB as { task: { id: string } }).task.id;
    const entryBId = (rpcB as { schedule_entry: { id: string } }).schedule_entry.id;

    // User A cannot read User B's task or schedule entry
    const { data: readTask } = await userAClient
      .from("tasks")
      .select("*")
      .eq("id", taskBId)
      .maybeSingle();
    expect(readTask).toBeNull();

    const { data: readEntry } = await userAClient
      .from("schedule_entries")
      .select("*")
      .eq("id", entryBId)
      .maybeSingle();
    expect(readEntry).toBeNull();

    // User A cannot update or delete User B's task
    const { data: updateRows } = await userAClient
      .from("tasks")
      .update({ title: "Hijacked" })
      .eq("id", taskBId)
      .select("id");
    expect(updateRows).toEqual([]);

    const { data: deleteRows } = await userAClient
      .from("tasks")
      .delete()
      .eq("id", taskBId)
      .select("id");
    expect(deleteRows).toEqual([]);

    // User A cannot insert a checklist item pointing to User B's task
    const { error: badChecklist } = await userAClient.from("task_checklist_items").insert({
      task_id: taskBId,
      user_id: userAId,
      label: "Sneaky item",
    });
    expect(badChecklist).not.toBeNull();
  });
});
