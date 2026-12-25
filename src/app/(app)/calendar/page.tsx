import { requirePageUser } from "@/lib/auth/session";
import { listScheduleEntries } from "@/lib/server/schedule-service";
import { ScheduleWorkspace } from "@/features/schedule/ScheduleWorkspace";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const { supabase, user } = await requirePageUser("/calendar");
  const sp = await searchParams;

  const [entries, profileRes] = await Promise.all([
    listScheduleEntries(supabase, user.id, { includePast: true }),
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
  ]);

  return (
    <ScheduleWorkspace
      initialEntries={entries}
      timezone={(profileRes.data?.timezone as string) ?? "UTC"}
      defaultView="month"
      pageTitle="Calendar"
      openComposerInitially={sp.new === "1"}
    />
  );
}
