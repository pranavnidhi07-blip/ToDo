import { requireApiUser } from "@/lib/auth/session";
import { jsonError, jsonOk, unexpectedErrorResponse } from "@/lib/server/api-response";
import { getDashboardSummary } from "@/lib/server/dashboard-service";

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { data: profile } = await supabase
      .from("profiles")
      .select("timezone")
      .eq("id", user.id)
      .maybeSingle();

    const summary = await getDashboardSummary(
      supabase,
      user.id,
      (profile?.timezone as string) ?? "UTC"
    );
    return jsonOk(summary);
  } catch (err) {
    return unexpectedErrorResponse("GET /api/dashboard", err);
  }
}
