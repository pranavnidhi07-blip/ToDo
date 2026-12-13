import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const approveSchema = z.object({
  plan_id: z.string().uuid(),
  replace_future: z.boolean().default(true),
  sessions: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(240),
        kind: z.enum(["study", "practice", "revision", "mock_test"]),
        starts_at: z.string().datetime({ offset: true }),
        ends_at: z.string().datetime({ offset: true }),
        timezone: z.string().min(1),
        notes: z.string().optional(),
      })
    )
    .max(200),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    await context.params;
    const body = await request.json().catch(() => null);
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { data, error } = await supabase.rpc("approve_study_plan", {
      p_plan_id: parsed.data.plan_id,
      p_sessions: parsed.data.sessions,
      p_replace_future: parsed.data.replace_future,
    });

    if (error) {
      if (error.code === "P0002") {
        return jsonError(404, "NOT_FOUND", "Draft study plan not found.");
      }
      throw error;
    }

    return jsonOk(data);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/exams/:id/approve-plan", err);
  }
}
