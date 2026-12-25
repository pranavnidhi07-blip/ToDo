import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { jsonError, unexpectedErrorResponse } from "@/lib/server/api-response";

function toCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";

    const [profileRes, prefRes, tasksRes, entriesRes, subjectsRes, projectsRes, remindersRes] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
        supabase.from("tasks").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase
          .from("schedule_entries")
          .select("*")
          .eq("user_id", user.id)
          .order("starts_at", { ascending: false }),
        supabase.from("subjects").select("*, modules(*, topics(*))").eq("user_id", user.id),
        supabase.from("projects_courses").select("*, milestones(*)").eq("user_id", user.id),
        supabase.from("reminders").select("*").eq("user_id", user.id),
      ]);

    const exportBundle = {
      exported_at: new Date().toISOString(),
      schema_version: "1.0",
      profile: profileRes.data,
      preferences: prefRes.data,
      tasks: tasksRes.data ?? [],
      schedule_entries: entriesRes.data ?? [],
      subjects: subjectsRes.data ?? [],
      projects_courses: projectsRes.data ?? [],
      reminders: remindersRes.data ?? [],
    };

    if (format === "csv") {
      const headers = ["record_type", "id", "domain", "title", "status", "due_or_start_at", "created_at"];
      const rows: string[] = [headers.join(",")];

      for (const t of exportBundle.tasks) {
        rows.push(
          ["task", t.id, t.domain, t.title, t.status, t.due_at ?? "", t.created_at]
            .map(toCsvCell)
            .join(",")
        );
      }
      for (const e of exportBundle.schedule_entries) {
        rows.push(
          ["schedule_entry", e.id, e.domain, e.title, e.status, e.starts_at, e.created_at]
            .map(toCsvCell)
            .join(",")
        );
      }

      return new NextResponse(rows.join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="todo-export.csv"',
        },
      });
    }

    return new NextResponse(JSON.stringify(exportBundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="todo-export.json"',
      },
    });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/export", err);
  }
}
