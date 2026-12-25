import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";

const retentionValueSchema = z.union([
  z.literal("never"),
  z.string().regex(/^\d+$/, "Must be 'never' or integer days"),
]);

const retentionPostSchema = z.object({
  retention_rules: z
    .object({
      tasks: retentionValueSchema,
      study_sessions: retentionValueSchema,
      events: retentionValueSchema,
      reminders: retentionValueSchema,
      academic_history: retentionValueSchema,
      general_history: retentionValueSchema,
    })
    .optional(),
  run_cleanup_now: z.boolean().default(false),
});

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const [prefRes, previewRes] = await Promise.all([
      supabase
        .from("user_preferences")
        .select("retention_rules")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase.rpc("run_history_retention_cleanup", { p_dry_run: true }),
    ]);

    if (prefRes.error) throw prefRes.error;
    if (previewRes.error) throw previewRes.error;

    return jsonOk({
      retention_rules: prefRes.data?.retention_rules ?? {},
      preview: previewRes.data,
    });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/retention", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    const parsed = retentionPostSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    if (parsed.data.retention_rules) {
      const { error: upErr } = await supabase
        .from("user_preferences")
        .update({ retention_rules: parsed.data.retention_rules })
        .eq("user_id", user.id);
      if (upErr) throw upErr;
    }

    const { data: cleanupResult, error: rpcErr } = await supabase.rpc(
      "run_history_retention_cleanup",
      { p_dry_run: !parsed.data.run_cleanup_now }
    );

    if (rpcErr) throw rpcErr;
    return jsonOk({ result: cleanupResult });
  } catch (err) {
    return unexpectedErrorResponse("POST /api/retention", err);
  }
}
