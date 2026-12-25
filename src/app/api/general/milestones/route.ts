import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const createMilestoneSchema = z.object({
  project_course_id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
});

const patchMilestoneSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["not_started", "in_progress", "completed"]),
});

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = createMilestoneSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data, error } = await supabase
      .from("milestones")
      .insert({
        user_id: user.id,
        project_course_id: parsed.data.project_course_id,
        title: parsed.data.title,
        due_at: parsed.data.due_at ?? null,
      })
      .select("*")
      .single();

    if (error) throw error;
    return jsonOk({ milestone: data }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/general/milestones", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = patchMilestoneSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data, error } = await supabase
      .from("milestones")
      .update({ status: parsed.data.status })
      .eq("id", parsed.data.id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Milestone not found.");
    return jsonOk({ milestone: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/general/milestones", err);
  }
}
