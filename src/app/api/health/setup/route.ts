import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const TABLES = ["profiles", "user_preferences", "tasks", "task_checklist_items", "schedule_templates", "schedule_entries", "admin_memberships", "academic_terms", "subjects", "modules", "topics", "projects_courses", "milestones", "reminders", "notification_subscriptions", "study_plans", "routine_templates_catalog"];

export async function GET() {
  const lines: string[] = [];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    lines.push("PROBLEM: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is missing from .env.local");
  } else {
    lines.push(`Supabase address: ${url}`);
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user }, error } = await supabase.auth.getUser();
      lines.push(user ? "Signed in: yes" : `Signed in: no (${error?.message ?? "sign in, then reload this page"})`);
      for (const table of TABLES) {
        const res = await supabase.from(table).select("*").limit(1);
        lines.push(res.error ? `PROBLEM ${table}: ${res.error.code} ${res.error.message || "could not reach the database"}` : `OK ${table}`);
      }
    } catch (err) {
      lines.push(`PROBLEM: cannot connect (${err instanceof Error ? err.message : "unknown error"})`);
    }
  }
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
