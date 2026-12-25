import { requirePageUser } from "@/lib/auth/session";
import { listProjectsCourses } from "@/lib/server/general-service";
import { GeneralWorkspace } from "@/features/general/GeneralWorkspace";
import type { CustomCategory } from "@/types/domain";

export default async function GeneralPage() {
  const { supabase, user } = await requirePageUser("/general");
  const [items, prefRes] = await Promise.all([
    listProjectsCourses(supabase, user.id),
    supabase
      .from("user_preferences")
      .select("custom_categories")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  return (
    <GeneralWorkspace
      initialItems={items}
      initialCustomCategories={
        (prefRes.data?.custom_categories as CustomCategory[] | undefined) ?? []
      }
    />
  );
}
