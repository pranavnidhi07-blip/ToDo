import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import {
  createTask,
  DomainConflictError,
  listTasks,
} from "@/lib/server/tasks-service";
import { createTaskSchema, taskListQuerySchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) {
      return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsedQuery = taskListQuerySchema.safeParse(rawParams);
    if (!parsedQuery.success) {
      return validationErrorResponse(parsedQuery.error);
    }

    const result = await listTasks(supabase, user.id, parsedQuery.data);
    return jsonOk(result);
  } catch (err) {
    return unexpectedErrorResponse("GET /api/tasks", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) {
      return jsonError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const body = await request.json().catch(() => null);
    if (!body) {
      return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }

    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const result = await createTask(supabase, user.id, parsed.data);
    return jsonOk(result, 201);
  } catch (err) {
    if (err instanceof DomainConflictError) {
      return jsonError(409, "SCHEDULE_CONFLICT", err.message, {
        conflicts: err.conflicts,
      });
    }
    const db = err as { code?: string; message?: string };
    if (db?.code) return jsonError(500, "DB_ERROR", `Database error ${db.code}: ${db.message}`);
    return unexpectedErrorResponse("POST /api/tasks", err);
  }
}
