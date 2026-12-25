import { requirePageUser } from "@/lib/auth/session";
import { listRoutineCatalog, listUserScheduleTemplates } from "@/lib/server/routines-service";
import { RoutinesWorkspace } from "@/features/routines/RoutinesWorkspace";

export default async function RoutinesPage() {
  const { supabase, user } = await requirePageUser("/routines");

  const [catalog, templates, profileRes] = await Promise.all([
    listRoutineCatalog(supabase),
    listUserScheduleTemplates(supabase, user.id),
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
  ]);

  return (
    <RoutinesWorkspace
      catalog={catalog}
      initialTemplates={templates}
      timezone={(profileRes.data?.timezone as string) ?? "UTC"}
    />
  );
}
