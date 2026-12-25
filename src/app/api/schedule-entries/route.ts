import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import {
  createScheduleEntry,
  listScheduleEntries,
} from "@/lib/server/schedule-service";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import { createScheduleEntrySchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const sp = request.nextUrl.searchParams;
    const domain = sp.get("domain");
    const items = await listScheduleEntries(supabase, user.id, {
      start: sp.get("start") ?? undefined,
      end: sp.get("end") ?? undefined,
      domain: domain === "academic" || domain === "general" ? domain : undefined,
      kind: sp.get("kind") ?? undefined,
      includePast: sp.get("include_past") === "true",
    });

    return jsonOk({ items });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/schedule-entries", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    if (!body) return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");

    const parsed = createScheduleEntrySchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const result = await createScheduleEntry(supabase, user.id, parsed.data);
    return jsonOk(result, 201);
  } catch (err) {
    if (err instanceof DomainConflictError) {
      return jsonError(409, "SCHEDULE_CONFLICT", err.message, {
        conflicts: err.conflicts,
      });
    }
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    return unexpectedErrorResponse("POST /api/schedule-entries", err);
  }
}
