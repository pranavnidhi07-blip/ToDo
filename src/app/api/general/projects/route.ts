import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { createProjectCourse, listProjectsCourses } from "@/lib/server/general-service";
import { createProjectCourseSchema } from "@/lib/validation/schemas";

const patchProjectSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["not_started", "in_progress", "completed", "paused"]).optional(),
  progress_percent: z.number().int().min(0).max(100).optional(),
  problems_solved_count: z.number().int().min(0).optional(),
  lessons_completed_count: z.number().int().min(0).optional(),
});

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const items = await listProjectsCourses(supabase, user.id);
    return jsonOk({ items });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/general/projects", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = createProjectCourseSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const created = await createProjectCourse(supabase, user.id, parsed.data);
    return jsonOk({ item: created }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/general/projects", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = patchProjectSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { id, ...patch } = parsed.data;
    const { data, error } = await supabase
      .from("projects_courses")
      .update(patch)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Project or course not found.");
    return jsonOk({ item: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/general/projects", err);
  }
}
