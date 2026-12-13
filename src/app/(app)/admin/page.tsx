import { redirect } from "next/navigation";
import { getAdminServiceClient } from "@/lib/auth/admin";
import { checkIsAdmin, requirePageUser } from "@/lib/auth/session";
import { AdminWorkspace } from "@/features/admin/AdminWorkspace";

export default async function AdminPage() {
  const { user } = await requirePageUser("/admin");
  const isAdmin = await checkIsAdmin(user.id);
  if (!isAdmin) {
    redirect("/dashboard");
  }

  const admin = getAdminServiceClient();
  const [tplRes, assetRes, usersRes, auditRes] = await Promise.all([
    admin.from("routine_templates_catalog").select("id, slug, title, audience_label, is_published"),
    admin.from("curated_assets").select("key, label, emoji, default_domain, is_active"),
    admin.auth.admin.listUsers({ page: 1, perPage: 50 }),
    admin.from("audit_events").select("id, action, entity_type, created_at").order("created_at", { ascending: false }).limit(30),
  ]);

  const users = (usersRes.data?.users ?? []).map((u) => ({
    id: u.id,
    email: u.email ?? null,
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at ?? null,
    banned_until: (u as { banned_until?: string | null }).banned_until ?? null,
  }));

  return (
    <AdminWorkspace
      initialTemplates={tplRes.data ?? []}
      initialAssets={assetRes.data ?? []}
      initialUsers={users}
      initialAudit={auditRes.data ?? []}
    />
  );
}
