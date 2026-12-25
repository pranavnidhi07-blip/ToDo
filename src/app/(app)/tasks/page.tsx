import { requirePageUser } from "@/lib/auth/session";
import { listTasks } from "@/lib/server/tasks-service";
import { TasksWorkspace } from "@/features/tasks/TasksWorkspace";
import type { Domain } from "@/types/domain";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ domain?: string; new?: string; q?: string }>;
}) {
  const { supabase, user } = await requirePageUser("/tasks");
  const sp = await searchParams;

  const [tasksData, profileRes] = await Promise.all([
    listTasks(supabase, user.id, {
      include_archived: false,
      page: 1,
      page_size: 100,
    }),
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
  ]);

  const initialDomain: Domain | undefined =
    sp.domain === "academic" || sp.domain === "general" ? sp.domain : undefined;

  return (
    <TasksWorkspace
      initialTasks={tasksData.items}
      timezone={(profileRes.data?.timezone as string) ?? "UTC"}
      initialDomainFilter={initialDomain}
      initialSearchQuery={sp.q ?? ""}
      openComposerInitially={sp.new === "1"}
    />
  );
}
