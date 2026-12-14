import { requirePageUser } from "@/lib/auth/session";
import { OnboardingWizard } from "@/features/onboarding/OnboardingWizard";
import type { DisplayMode, VisualProfile } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const { supabase, user } = await requirePageUser("/onboarding");

  const [profileRes, prefRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, timezone, week_starts_on, onboarding_step, onboarding_draft")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("user_preferences")
      .select("display_mode, visual_profile")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  return (
    <OnboardingWizard
      initialDisplayName={(profileRes.data?.display_name as string | undefined) ?? ""}
      initialTimezone={(profileRes.data?.timezone as string | undefined) ?? "UTC"}
      initialWeekStartsOn={(profileRes.data?.week_starts_on as number | undefined) ?? 1}
      initialMode={(prefRes.data?.display_mode as DisplayMode | undefined) ?? "day"}
      initialProfile={(prefRes.data?.visual_profile as VisualProfile | undefined) ?? "neutral"}
      initialStep={(profileRes.data?.onboarding_step as number | undefined) ?? 1}
      initialDraft={
        (profileRes.data?.onboarding_draft as Record<string, unknown> | undefined) ?? {}
      }
    />
  );
}
