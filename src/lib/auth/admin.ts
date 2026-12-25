import { createClient } from "@supabase/supabase-js";
import { requireApiUser } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";

export function getAdminServiceClient() {
  const env = getServerEnv();
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for admin operations.");
  }
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function requireAdminApiUser() {
  const { supabase, user } = await requireApiUser();
  if (!user) {
    return { status: 401 as const, user: null, role: null };
  }

  const { data: membership } = await supabase
    .from("admin_memberships")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || (membership.role !== "owner" && membership.role !== "admin")) {
    return { status: 403 as const, user, role: null };
  }

  return { status: 200 as const, user, role: membership.role as "owner" | "admin" };
}
