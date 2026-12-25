import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { createSubject, listAcademicOverview } from "@/lib/server/academic-service";
import { createSubjectSchema } from "@/lib/validation/schemas";

const patchSubjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(160).optional(),
  exam_at: z.string().datetime({ offset: true }).nullable().optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  color: z.string().min(1).max(30).optional(),
  icon: z.string().min(1).max(30).optional(),
});

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const overview = await listAcademicOverview(supabase, user.id);
    return jsonOk(overview);
  } catch (err) {
    return unexpectedErrorResponse("GET /api/academic/subjects", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = createSubjectSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const created = await createSubject(supabase, parsed.data);
    return jsonOk(created, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/academic/subjects", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = patchSubjectSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { id, ...patch } = parsed.data;
    const { data, error } = await supabase
      .from("subjects")
      .update(patch)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Subject not found.");
    return jsonOk({ subject: data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/academic/subjects", err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const id = request.nextUrl.searchParams.get("id");
    if (!id) return jsonError(400, "INVALID_ID", "Subject id is required.");

    const { data, error } = await supabase
      .from("subjects")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError(404, "NOT_FOUND", "Subject not found.");
    return jsonOk({ deleted_id: data.id });
  } catch (err) {
    return unexpectedErrorResponse("DELETE /api/academic/subjects", err);
  }
}
