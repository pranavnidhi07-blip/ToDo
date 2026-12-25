import { requirePageUser } from "@/lib/auth/session";
import { SettingsForm } from "@/features/settings/SettingsForm";
import type { Profile, UserPreferences } from "@/types/domain";

export default async function SettingsPage() {
  const { supabase, user } = await requirePageUser("/settings");

  const [profileRes, prefRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Manage your account, appearance, notifications, academic &amp; scheduling defaults, accessibility, and data controls.
        </p>
      </div>
      <SettingsForm
        profile={{ ...(profileRes.data as Profile), display_name: profileRes.data?.display_name || String(user.user_metadata?.display_name ?? "") }}
        preferences={(prefRes.data as UserPreferences | null) ?? null}
        userEmail={user.email ?? ""}
      />
    </div>
  );
}
