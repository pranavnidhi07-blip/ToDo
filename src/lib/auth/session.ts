import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getOptionalUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function requirePageUser(redirectPath?: string) {
  const { supabase, user } = await getOptionalUser();
  if (!user) {
    const target = redirectPath ? `/login?next=${encodeURIComponent(redirectPath)}` : "/login";
    redirect(target);
  }
  return { supabase, user };
}

export async function requireApiUser() {
  const { supabase, user } = await getOptionalUser();
  if (!user) {
    return { supabase, user: null };
  }
  return { supabase, user };
}

export async function checkIsAdmin(userId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("admin_memberships")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data?.role === "owner" || data?.role === "admin");
}
