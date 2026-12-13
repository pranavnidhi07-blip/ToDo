import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { createSubject, listAcademicOverview } from "@/lib/server/academic-service";
import { createSubjectSchema } from "@/lib/validation/schemas";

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
