import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkIsAdmin, requirePageUser } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import { AlarmCenter, GenderSync } from "@/components/premium/Premium";
import type { DisplayMode } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user } = await requirePageUser("/dashboard");

  let displayMode: DisplayMode = "day";
  let displayName = user.email || "User";
  let isAdmin = false;
  let reducedMotion = false;
  let highContrast = false;
  let unreadRemindersCount = 0;

  try {
    const [profileRes, prefRes, adminFlag, remCountRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("display_name, timezone, onboarding_completed_at")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_preferences")
        .select("display_mode, accessibility_settings")
        .eq("user_id", user.id)
        .maybeSingle(),
      checkIsAdmin(user.id),
      supabase
        .from("reminders")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .in("status", ["pending", "snoozed"]),
    ]);

    if (prefRes.data?.display_mode === "day" || prefRes.data?.display_mode === "night") {
      displayMode = prefRes.data.display_mode;
    }
    const a11y = prefRes.data?.accessibility_settings as
      | { reduced_motion?: boolean; high_contrast?: boolean }
      | undefined;
    reducedMotion = Boolean(a11y?.reduced_motion);
    highContrast = Boolean(a11y?.high_contrast);

    if (profileRes.data?.display_name) {
      displayName = String(profileRes.data.display_name);
    }
    isAdmin = adminFlag;
    unreadRemindersCount = remCountRes.count ?? 0;
  } catch (err) {
    console.error(
      "AuthenticatedAppLayout data load fallback:",
      err instanceof Error ? err.message : "unknown"
    );
  }

  return (
    <AppShell
      initialMode={displayMode}
      displayName={displayName}
      isAdmin={isAdmin}
      reducedMotion={reducedMotion}
      highContrast={highContrast}
      unreadRemindersCount={unreadRemindersCount}
    >
      {children}
      <AlarmCenter />
      <ProfileTheme />
    </AppShell>
  );
}

async function ProfileTheme() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("gender, display_name").eq("id", user.id).maybeSingle();
  // Copy the name given at sign-up into the profile if it never got there.
  const signupName = String(user.user_metadata?.display_name ?? "").trim();
  if (signupName && !data?.display_name) {
    await supabase.from("profiles").upsert({ id: user.id, display_name: signupName }, { onConflict: "id" });
  }
  return <GenderSync gender={data?.gender ?? ""} />;
}
