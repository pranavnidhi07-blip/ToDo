import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { createTopic } from "@/lib/server/academic-service";
import { createTopicSchema } from "@/lib/validation/schemas";

const patchTopicSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  status: z.enum(["not_started", "in_progress", "completed"]).optional(),
  revision_status: z.enum(["none", "needs_revision", "revised"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = createTopicSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const topic = await createTopic(supabase, user.id, parsed.data);
    return jsonOk({ topic }, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/academic/topics", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = patchTopicSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { id, ...patch } = parsed.data;
    const { data, error } = await supabase
      .from("topics")
      .update(patch)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Topic not found.");
    return jsonOk({ topic: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/academic/topics", err);
  }
}
