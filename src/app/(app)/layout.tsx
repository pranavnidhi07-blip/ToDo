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

  const [profileRes, prefRes, isAdmin] = await Promise.all([
    supabase.from("profiles").select("display_name, timezone, onboarding_completed_at").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("display_mode, visual_profile").eq("user_id", user.id).maybeSingle(),
    checkIsAdmin(user.id),
  ]);

  const displayMode = (prefRes.data?.display_mode as DisplayMode | undefined) ?? "day";
  const visualProfile = (prefRes.data?.visual_profile as VisualProfile | undefined) ?? "neutral";
  const displayName = (profileRes.data?.display_name as string | undefined) || user.email || "User";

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
