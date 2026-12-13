import { requirePageUser } from "@/lib/auth/session";
import { listScheduleEntries } from "@/lib/server/schedule-service";
import { ScheduleWorkspace } from "@/features/schedule/ScheduleWorkspace";

export default async function TimetablePage() {
  const { supabase, user } = await requirePageUser("/timetable");

  const [entries, profileRes] = await Promise.all([
    listScheduleEntries(supabase, user.id, { includePast: false }),
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
  ]);

  return (
    <ScheduleWorkspace
      initialEntries={entries}
      timezone={(profileRes.data?.timezone as string) ?? "UTC"}
      defaultView="week"
      pageTitle="Timetable"
    />
  );
}
