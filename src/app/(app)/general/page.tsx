import { requirePageUser } from "@/lib/auth/session";
import { listProjectsCourses } from "@/lib/server/general-service";
import { GeneralWorkspace } from "@/features/general/GeneralWorkspace";

export default async function GeneralPage() {
  const { supabase, user } = await requirePageUser("/general");
  const items = await listProjectsCourses(supabase, user.id);
  return <GeneralWorkspace initialItems={items} />;
}
