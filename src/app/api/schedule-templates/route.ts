import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import {
  confirmAndCreateRoutines,
  listRoutineCatalog,
  listUserScheduleTemplates,
} from "@/lib/server/routines-service";
import { confirmRoutineBatchSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const [catalog, templates] = await Promise.all([
      listRoutineCatalog(supabase),
      listUserScheduleTemplates(supabase, user.id),
    ]);

    return jsonOk({ catalog, templates });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/schedule-templates", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    if (!body) return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");

    const parsed = confirmRoutineBatchSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const result = await confirmAndCreateRoutines(supabase, user.id, parsed.data);
    return jsonOk(result, 201);
  } catch (err) {
    return unexpectedErrorResponse("POST /api/schedule-templates", err);
  }
}
