import { type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import { updatePreferencesSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const [profileRes, prefRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
    ]);

    if (profileRes.error) throw profileRes.error;
    if (prefRes.error) throw prefRes.error;

    return jsonOk({ profile: profileRes.data, preferences: prefRes.data });
  } catch (err) {
    return unexpectedErrorResponse("GET /api/preferences", err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const body = await request.json().catch(() => null);
    if (!body) return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");

    const parsed = updatePreferencesSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const input = parsed.data;
    const profilePatch: Record<string, unknown> = {};
    if (input.display_name !== undefined) profilePatch.display_name = input.display_name;
    if (input.gender !== undefined) profilePatch.gender = input.gender;
    if (input.timezone !== undefined) profilePatch.timezone = input.timezone;
    if (input.locale !== undefined) profilePatch.locale = input.locale;
    if (input.week_starts_on !== undefined) profilePatch.week_starts_on = input.week_starts_on;
    if (input.onboarding_step !== undefined) profilePatch.onboarding_step = input.onboarding_step;
    if (input.onboarding_draft !== undefined) profilePatch.onboarding_draft = input.onboarding_draft;
    if (input.onboarding_completed === true) {
      profilePatch.onboarding_completed_at = new Date().toISOString();
    }

    const prefPatch: Record<string, unknown> = {};
    if (input.display_mode !== undefined) prefPatch.display_mode = input.display_mode;
    if (input.visual_profile !== undefined) prefPatch.visual_profile = input.visual_profile;
    if (input.quiet_hours !== undefined) prefPatch.quiet_hours = input.quiet_hours;
    if (input.accessibility_settings !== undefined) {
      prefPatch.accessibility_settings = input.accessibility_settings;
    }
    if (input.notification_defaults !== undefined) {
      prefPatch.notification_defaults = input.notification_defaults;
    }
    if (input.academic_defaults !== undefined) {
      prefPatch.academic_defaults = input.academic_defaults;
    }
    if (input.scheduling_defaults !== undefined) {
      prefPatch.scheduling_defaults = input.scheduling_defaults;
    }
    if (input.custom_categories !== undefined) {
      prefPatch.custom_categories = input.custom_categories;
    }

    const ops: Promise<unknown>[] = [];
    if (Object.keys(profilePatch).length > 0) {
      ops.push(
        Promise.resolve(
          supabase
            .from("profiles")
            .upsert({ id: user.id, ...profilePatch }, { onConflict: "id" })
            .select("*")
            .single()
        ).then(({ error }) => {
          if (error) throw error;
        })
      );
    }
    if (Object.keys(prefPatch).length > 0) {
      ops.push(
        Promise.resolve(
          supabase
            .from("user_preferences")
            .upsert({ user_id: user.id, ...prefPatch }, { onConflict: "user_id" })
            .select("*")
            .single()
        ).then(({ error }) => {
          if (error) throw error;
        })
      );
    }

    await Promise.all(ops);

    const [profileRes, prefRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
    ]);

    return jsonOk({ profile: profileRes.data, preferences: prefRes.data });
  } catch (err) {
    return unexpectedErrorResponse("PATCH /api/preferences", err);
  }
}
