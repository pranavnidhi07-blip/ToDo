import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import {
  applyMissedRecovery,
  listMissedSessionsWithProposals,
} from "@/lib/server/recovery-service";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import { recoveryApplySchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const items = await listMissedSessionsWithProposals(supabase, user.id);
    return jsonOk({ items });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/recovery", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = recoveryApplySchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const res = await applyMissedRecovery(supabase, user.id, parsed.data);
    return jsonOk(res);
  } catch (err) {
    if (err instanceof DomainNotFoundError) {
      return jsonError(404, "NOT_FOUND", err.message);
    }
    if (err instanceof DomainConflictError) {
      return jsonError(400, "INVALID_RECOVERY", err.message);
    }
    return unexpectedErrorResponse("POST /api/recovery", err);
  }
}
