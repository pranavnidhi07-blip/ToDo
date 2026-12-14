-- 0004_grant_authenticated_privileges.sql
-- Explicit least-privilege PostgreSQL table and RPC grants for `authenticated` and `service_role`.
-- Fixes Postgres 42501 "permission denied for table ..." on Supabase Cloud where RLS policies
-- alone are insufficient without explicit role-level GRANTs (SDD 11.2).

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- User-owned tables (protected by explicit auth.uid() RLS policies)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.user_preferences,
  public.tasks,
  public.task_checklist_items,
  public.schedule_templates,
  public.schedule_entries,
  public.academic_terms,
  public.subjects,
  public.modules,
  public.topics,
  public.projects_courses,
  public.milestones,
  public.reminders,
  public.notification_subscriptions,
  public.study_plans
TO authenticated;

-- Read-only tables for authenticated clients (mutations are server/admin-only via service_role)
GRANT SELECT ON TABLE
  public.routine_templates_catalog,
  public.curated_assets,
  public.admin_memberships,
  public.notification_outbox
TO authenticated;

-- Full privileges for service_role (server-only background dispatch & admin services)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Explicit EXECUTE grants for SECURITY INVOKER user RPCs
GRANT EXECUTE ON FUNCTION
  public.create_task_with_schedule(text, text, text, text, text, timestamptz, integer, text, timestamptz, timestamptz, text, text, boolean),
  public.delete_task_safe(uuid, text),
  public.create_subject_with_modules(text, uuid, timestamptz, smallint, text, text, text, text[]),
  public.approve_study_plan(uuid, jsonb, boolean),
  public.run_history_retention_cleanup(boolean)
TO authenticated;

-- Ensure server-only functions stay inaccessible to client roles
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_due_reminders(integer) FROM PUBLIC, anon, authenticated;
