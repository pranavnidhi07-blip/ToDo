import { checkIsAdmin, requirePageUser } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import type { DisplayMode, VisualProfile } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user } = await requirePageUser("/dashboard");

  let displayMode: DisplayMode = "day";
  let visualProfile: VisualProfile = "neutral";
  let displayName = user.email || "User";
  let isAdmin = false;

  try {
    const [profileRes, prefRes, adminFlag] = await Promise.all([
      supabase
        .from("profiles")
        .select("display_name, timezone, onboarding_completed_at")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_preferences")
        .select("display_mode, visual_profile")
        .eq("user_id", user.id)
        .maybeSingle(),
      checkIsAdmin(user.id),
    ]);

    if (prefRes.data?.display_mode === "day" || prefRes.data?.display_mode === "night") {
      displayMode = prefRes.data.display_mode;
    }
    if (
      prefRes.data?.visual_profile === "feminine" ||
      prefRes.data?.visual_profile === "masculine" ||
      prefRes.data?.visual_profile === "neutral"
    ) {
      visualProfile = prefRes.data.visual_profile;
    }
    if (profileRes.data?.display_name) {
      displayName = String(profileRes.data.display_name);
    }
    isAdmin = adminFlag;
  } catch (err) {
    console.error("AuthenticatedAppLayout data load fallback:", err instanceof Error ? err.message : "unknown");
  }

  return (
    <AppShell
      initialMode={displayMode}
      initialProfile={visualProfile}
      displayName={displayName}
      isAdmin={isAdmin}
    >
      {children}
    </AppShell>
  );
}
