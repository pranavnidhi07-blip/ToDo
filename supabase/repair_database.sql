-- 0001_p1_foundation.sql
-- P1 Foundation: Profiles, Preferences, Tasks, Checklist Items, Schedule Templates & Entries,
-- Admin Memberships, Audit Events, Strict RLS Policies, and Atomic Transactional RPCs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_path text,
  timezone text NOT NULL DEFAULT 'UTC',
  locale text NOT NULL DEFAULT 'en-US',
  week_starts_on smallint NOT NULL DEFAULT 1 CHECK (week_starts_on BETWEEN 0 AND 6),
  onboarding_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. User Preferences (1:1 with auth.users)
create table if not exists public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_mode text NOT NULL DEFAULT 'day' CHECK (display_mode IN ('day', 'night')),
  visual_profile text NOT NULL DEFAULT 'neutral' CHECK (visual_profile IN ('feminine', 'masculine', 'neutral')),
  quiet_hours jsonb NOT NULL DEFAULT '{"enabled":false,"start":"22:00","end":"07:00"}'::jsonb,
  accessibility_settings jsonb NOT NULL DEFAULT '{"reduced_motion":false,"high_contrast":false}'::jsonb,
  notification_defaults jsonb NOT NULL DEFAULT '{"academic":true,"general":true,"tasks":true,"exams":true,"events":true,"daily_summaries":false}'::jsonb,
  retention_rules jsonb NOT NULL DEFAULT '{"tasks":"never","study_sessions":"never","events":"never","reminders":"never","academic_history":"never","general_history":"never"}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Tasks
create table if not exists public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain text NOT NULL CHECK (domain IN ('academic', 'general')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  description text,
  category text NOT NULL DEFAULT 'general',
  priority_suggested text NOT NULL DEFAULT 'medium' CHECK (priority_suggested IN ('high', 'medium', 'low')),
  priority_override text CHECK (priority_override IN ('high', 'medium', 'low')),
  priority_reason text,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'skipped', 'cancelled')),
  due_at timestamptz,
  estimated_minutes integer CHECK (estimated_minutes IS NULL OR (estimated_minutes > 0 AND estimated_minutes <= 1440)),
  completed_at timestamptz,
  archived_at timestamptz,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'schedule', 'routine', 'exam_plan')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tasks_id_user UNIQUE (id, user_id)
);

create index if not exists idx_tasks_user_status_due ON public.tasks (user_id, status, due_at);
create index if not exists idx_tasks_user_domain_priority ON public.tasks (user_id, domain, priority_suggested);
create index if not exists idx_tasks_user_created ON public.tasks (user_id, created_at DESC);

drop trigger if exists trg_tasks_updated_at on public.tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Task Checklist Items
create table if not exists public.task_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 240),
  is_done boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_checklist_task_owner FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE CASCADE
);

create index if not exists idx_checklist_task ON public.task_checklist_items (user_id, task_id, sort_order);

drop trigger if exists trg_task_checklist_items_updated_at on public.task_checklist_items;
CREATE TRIGGER trg_task_checklist_items_updated_at
  BEFORE UPDATE ON public.task_checklist_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Schedule Templates (Durable recurring definitions)
create table if not exists public.schedule_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  domain text NOT NULL CHECK (domain IN ('academic', 'general')),
  category text NOT NULL DEFAULT 'routine',
  recurrence_rule text NOT NULL,
  weekdays smallint[] NOT NULL DEFAULT '{}',
  local_start_time time NOT NULL,
  local_end_time time NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  active_from date NOT NULL DEFAULT CURRENT_DATE,
  active_until date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_template_time_order CHECK (local_end_time > local_start_time),
  CONSTRAINT chk_template_date_order CHECK (active_until IS NULL OR active_until >= active_from),
  CONSTRAINT uq_schedule_templates_id_user UNIQUE (id, user_id)
);

create index if not exists idx_schedule_templates_user_active ON public.schedule_templates (user_id, is_active);

drop trigger if exists trg_schedule_templates_updated_at on public.schedule_templates;
CREATE TRIGGER trg_schedule_templates_updated_at
  BEFORE UPDATE ON public.schedule_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Schedule Entries (Reserved time intervals)
create table if not exists public.schedule_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id uuid,
  task_id uuid,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  kind text NOT NULL DEFAULT 'event' CHECK (kind IN ('event', 'task_session', 'routine', 'lecture', 'lab', 'study', 'practice', 'revision', 'mock_test', 'protected')),
  domain text NOT NULL CHECK (domain IN ('academic', 'general')),
  location_notes text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'missed', 'skipped', 'cancelled', 'archived')),
  timezone text NOT NULL DEFAULT 'UTC',
  occurrence_key text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'task', 'routine', 'exam_plan', 'recovery')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_schedule_entries_time_order CHECK (ends_at > starts_at),
  CONSTRAINT fk_schedule_entry_template_owner FOREIGN KEY (template_id, user_id) REFERENCES public.schedule_templates(id, user_id) ON DELETE SET NULL,
  CONSTRAINT fk_schedule_entry_task_owner FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE SET NULL
);

create UNIQUE index if not exists uq_schedule_entries_occurrence
  ON public.schedule_entries (user_id, template_id, occurrence_key)
  WHERE template_id IS NOT NULL AND occurrence_key IS NOT NULL;

create index if not exists idx_schedule_entries_user_window ON public.schedule_entries (user_id, starts_at, ends_at);
create index if not exists idx_schedule_entries_user_status ON public.schedule_entries (user_id, status, starts_at);
create index if not exists idx_schedule_entries_user_task ON public.schedule_entries (user_id, task_id) WHERE task_id IS NOT NULL;

drop trigger if exists trg_schedule_entries_updated_at on public.schedule_entries;
CREATE TRIGGER trg_schedule_entries_updated_at
  BEFORE UPDATE ON public.schedule_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Admin Memberships & Audit Events
create table if not exists public.admin_memberships (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

create table if not exists public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

create index if not exists idx_audit_events_created ON public.audit_events (created_at DESC);

-- Auto-provision profile & preferences on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
drop trigger if exists on_auth_user_created on auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================================================
-- Row Level Security (RLS)
-- =========================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- Profiles
drop policy if exists profiles_select_own on public.profiles;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());
drop policy if exists profiles_insert_own on public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
drop policy if exists profiles_update_own on public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
drop policy if exists profiles_delete_own on public.profiles;
CREATE POLICY profiles_delete_own ON public.profiles FOR DELETE TO authenticated
  USING (id = auth.uid());

-- User Preferences
drop policy if exists user_preferences_select_own on public.user_preferences;
CREATE POLICY user_preferences_select_own ON public.user_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());
drop policy if exists user_preferences_insert_own on public.user_preferences;
CREATE POLICY user_preferences_insert_own ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
drop policy if exists user_preferences_update_own on public.user_preferences;
CREATE POLICY user_preferences_update_own ON public.user_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists user_preferences_delete_own on public.user_preferences;
CREATE POLICY user_preferences_delete_own ON public.user_preferences FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Tasks
drop policy if exists tasks_select_own on public.tasks;
CREATE POLICY tasks_select_own ON public.tasks FOR SELECT TO authenticated
  USING (user_id = auth.uid());
drop policy if exists tasks_insert_own on public.tasks;
CREATE POLICY tasks_insert_own ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
drop policy if exists tasks_update_own on public.tasks;
CREATE POLICY tasks_update_own ON public.tasks FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists tasks_delete_own on public.tasks;
CREATE POLICY tasks_delete_own ON public.tasks FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Task Checklist Items
drop policy if exists task_checklist_select_own on public.task_checklist_items;
CREATE POLICY task_checklist_select_own ON public.task_checklist_items FOR SELECT TO authenticated
  USING (user_id = auth.uid());
drop policy if exists task_checklist_insert_own on public.task_checklist_items;
CREATE POLICY task_checklist_insert_own ON public.task_checklist_items FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
drop policy if exists task_checklist_update_own on public.task_checklist_items;
CREATE POLICY task_checklist_update_own ON public.task_checklist_items FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists task_checklist_delete_own on public.task_checklist_items;
CREATE POLICY task_checklist_delete_own ON public.task_checklist_items FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Schedule Templates
drop policy if exists schedule_templates_select_own on public.schedule_templates;
CREATE POLICY schedule_templates_select_own ON public.schedule_templates FOR SELECT TO authenticated
  USING (user_id = auth.uid());
drop policy if exists schedule_templates_insert_own on public.schedule_templates;
CREATE POLICY schedule_templates_insert_own ON public.schedule_templates FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
drop policy if exists schedule_templates_update_own on public.schedule_templates;
CREATE POLICY schedule_templates_update_own ON public.schedule_templates FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists schedule_templates_delete_own on public.schedule_templates;
CREATE POLICY schedule_templates_delete_own ON public.schedule_templates FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Schedule Entries
drop policy if exists schedule_entries_select_own on public.schedule_entries;
CREATE POLICY schedule_entries_select_own ON public.schedule_entries FOR SELECT TO authenticated
  USING (user_id = auth.uid());
drop policy if exists schedule_entries_insert_own on public.schedule_entries;
CREATE POLICY schedule_entries_insert_own ON public.schedule_entries FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
drop policy if exists schedule_entries_update_own on public.schedule_entries;
CREATE POLICY schedule_entries_update_own ON public.schedule_entries FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists schedule_entries_delete_own on public.schedule_entries;
CREATE POLICY schedule_entries_delete_own ON public.schedule_entries FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Admin Memberships: users may only check their own membership row; mutations are service_role only
drop policy if exists admin_memberships_select_own on public.admin_memberships;
CREATE POLICY admin_memberships_select_own ON public.admin_memberships FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Audit Events: service_role only (no authenticated/anon policies)

-- =========================================================
-- Atomic Transactional RPCs (SECURITY INVOKER — RLS enforced)
-- =========================================================

-- Create a task and optional first schedule entry atomically (TASK-10 / Sec 10.2)
CREATE OR REPLACE FUNCTION public.create_task_with_schedule(
  p_domain text,
  p_title text,
  p_description text DEFAULT NULL,
  p_category text DEFAULT 'general',
  p_priority_override text DEFAULT NULL,
  p_due_at timestamptz DEFAULT NULL,
  p_estimated_minutes integer DEFAULT NULL,
  p_source text DEFAULT 'manual',
  p_starts_at timestamptz DEFAULT NULL,
  p_ends_at timestamptz DEFAULT NULL,
  p_timezone text DEFAULT 'UTC',
  p_kind text DEFAULT 'task_session',
  p_allow_overlap boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_task public.tasks;
  v_entry public.schedule_entries;
  v_conflict_ids uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  IF p_starts_at IS NOT NULL AND p_ends_at IS NOT NULL AND NOT p_allow_overlap THEN
    SELECT ARRAY_AGG(id) INTO v_conflict_ids
    FROM public.schedule_entries
    WHERE user_id = v_uid
      AND status IN ('scheduled', 'in_progress')
      AND starts_at < p_ends_at
      AND ends_at > p_starts_at;

    IF v_conflict_ids IS NOT NULL AND array_length(v_conflict_ids, 1) > 0 THEN
      RAISE EXCEPTION 'SCHEDULE_CONFLICT:%', array_to_string(v_conflict_ids, ',') USING ERRCODE = '40001';
    END IF;
  END IF;

  INSERT INTO public.tasks (
    user_id, domain, title, description, category, priority_override,
    due_at, estimated_minutes, source
  )
  VALUES (
    v_uid, p_domain, trim(p_title), p_description, COALESCE(NULLIF(trim(p_category), ''), 'general'),
    p_priority_override, p_due_at, p_estimated_minutes, p_source
  )
  RETURNING * INTO v_task;

  IF p_starts_at IS NOT NULL AND p_ends_at IS NOT NULL THEN
    INSERT INTO public.schedule_entries (
      user_id, task_id, title, kind, domain, starts_at, ends_at, timezone, source
    )
    VALUES (
      v_uid, v_task.id, v_task.title, p_kind, v_task.domain, p_starts_at, p_ends_at,
      COALESCE(NULLIF(trim(p_timezone), ''), 'UTC'),
      CASE WHEN p_source = 'schedule' THEN 'manual' ELSE 'task' END
    )
    RETURNING * INTO v_entry;
  END IF;

  RETURN jsonb_build_object(
    'task', to_jsonb(v_task),
    'schedule_entry', CASE WHEN v_entry.id IS NOT NULL THEN to_jsonb(v_entry) ELSE NULL END
  );
END;
$$;

-- Delete task safely: either delete linked future/active sessions or unlink & preserve them as events (Sec 6.1)
CREATE OR REPLACE FUNCTION public.delete_task_safe(
  p_task_id uuid,
  p_linked_action text DEFAULT 'unlink' -- 'unlink' | 'delete_links'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_deleted_id uuid;
  v_affected_entries integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  IF p_linked_action NOT IN ('unlink', 'delete_links') THEN
    RAISE EXCEPTION 'INVALID_LINKED_ACTION' USING ERRCODE = '22023';
  END IF;

  IF p_linked_action = 'delete_links' THEN
    DELETE FROM public.schedule_entries
    WHERE task_id = p_task_id AND user_id = v_uid;
    GET DIAGNOSTICS v_affected_entries = ROW_COUNT;
  ELSE
    UPDATE public.schedule_entries
    SET task_id = NULL,
        kind = CASE WHEN kind = 'task_session' THEN 'event' ELSE kind END
    WHERE task_id = p_task_id AND user_id = v_uid;
    GET DIAGNOSTICS v_affected_entries = ROW_COUNT;
  END IF;

  DELETE FROM public.tasks
  WHERE id = p_task_id AND user_id = v_uid
  RETURNING id INTO v_deleted_id;

  IF v_deleted_id IS NULL THEN
    RAISE EXCEPTION 'TASK_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'deleted_task_id', v_deleted_id,
    'linked_action', p_linked_action,
    'affected_schedule_entries', v_affected_entries
  );
END;
$$;

-- 0002_p2_core_product.sql
-- P2 Core Product: Routine Templates Catalog, Academic System, General Activities,
-- Reminders, Push Subscriptions, Notification Outbox, RLS Policies & Atomic RPCs.

-- 1. Routine Templates Catalog (Publicly readable to authenticated users when published)
create table if not exists public.routine_templates_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  description text NOT NULL,
  audience_label text NOT NULL,
  activity_definition jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_published boolean NOT NULL DEFAULT true,
  created_by_admin uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

drop trigger if exists trg_routine_templates_catalog_updated_at on public.routine_templates_catalog;
CREATE TRIGGER trg_routine_templates_catalog_updated_at
  BEFORE UPDATE ON public.routine_templates_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.routine_templates_catalog ENABLE ROW LEVEL SECURITY;

drop policy if exists routine_catalog_select_published on public.routine_templates_catalog;
CREATE POLICY routine_catalog_select_published ON public.routine_templates_catalog
  FOR SELECT TO authenticated
  USING (is_published = true);

-- Allow pausing recurring schedule templates without losing history
ALTER TABLE public.schedule_templates
  ADD COLUMN IF NOT EXISTS is_paused boolean NOT NULL DEFAULT false;

-- 2. Academic Terms, Subjects, Modules, Topics
create table if not exists public.academic_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  starts_on date,
  ends_on date,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_term_dates CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on),
  CONSTRAINT uq_academic_terms_id_user UNIQUE (id, user_id)
);

drop trigger if exists trg_academic_terms_updated_at on public.academic_terms;
CREATE TRIGGER trg_academic_terms_updated_at
  BEFORE UPDATE ON public.academic_terms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

create table if not exists public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  term_id uuid,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 160),
  exam_at timestamptz,
  difficulty smallint NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  priority_override text CHECK (priority_override IN ('high', 'medium', 'low')),
  target_grade text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_subjects_term_owner FOREIGN KEY (term_id, user_id) REFERENCES public.academic_terms(id, user_id) ON DELETE SET NULL,
  CONSTRAINT uq_subjects_id_user UNIQUE (id, user_id)
);

create index if not exists idx_subjects_user_exam ON public.subjects (user_id, exam_at);

drop trigger if exists trg_subjects_updated_at on public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

create table if not exists public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  sort_order integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  difficulty smallint NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  estimated_minutes integer NOT NULL DEFAULT 120 CHECK (estimated_minutes > 0 AND estimated_minutes <= 10000),
  target_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_modules_subject_owner FOREIGN KEY (subject_id, user_id) REFERENCES public.subjects(id, user_id) ON DELETE CASCADE,
  CONSTRAINT uq_modules_id_user UNIQUE (id, user_id)
);

create index if not exists idx_modules_subject_order ON public.modules (user_id, subject_id, sort_order);

drop trigger if exists trg_modules_updated_at on public.modules;
CREATE TRIGGER trg_modules_updated_at
  BEFORE UPDATE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

create table if not exists public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module_id uuid NOT NULL,
  parent_topic_id uuid,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  difficulty smallint NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  estimated_minutes integer NOT NULL DEFAULT 45 CHECK (estimated_minutes > 0 AND estimated_minutes <= 2880),
  target_at timestamptz,
  revision_status text NOT NULL DEFAULT 'none' CHECK (revision_status IN ('none', 'needs_revision', 'revised')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_topics_module_owner FOREIGN KEY (module_id, user_id) REFERENCES public.modules(id, user_id) ON DELETE CASCADE,
  CONSTRAINT uq_topics_id_user UNIQUE (id, user_id),
  CONSTRAINT fk_topics_parent_owner FOREIGN KEY (parent_topic_id, user_id) REFERENCES public.topics(id, user_id) ON DELETE CASCADE
);

create index if not exists idx_topics_module ON public.topics (user_id, module_id);

drop trigger if exists trg_topics_updated_at on public.topics;
CREATE TRIGGER trg_topics_updated_at
  BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. General Activities: Projects & Courses + Milestones
create table if not exists public.projects_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain text NOT NULL DEFAULT 'general' CHECK (domain IN ('academic', 'general')),
  type text NOT NULL CHECK (type IN ('coding_dsa', 'online_course', 'personal_project', 'hackathon', 'sport_fitness', 'hobby', 'other')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  provider_name text,
  target_at timestamptz,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('not_started', 'in_progress', 'completed', 'paused')),
  progress_percent smallint NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  problems_solved_count integer NOT NULL DEFAULT 0 CHECK (problems_solved_count >= 0),
  lessons_completed_count integer NOT NULL DEFAULT 0 CHECK (lessons_completed_count >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_projects_courses_id_user UNIQUE (id, user_id)
);

create index if not exists idx_projects_courses_user ON public.projects_courses (user_id, status);

drop trigger if exists trg_projects_courses_updated_at on public.projects_courses;
CREATE TRIGGER trg_projects_courses_updated_at
  BEFORE UPDATE ON public.projects_courses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

create table if not exists public.milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_course_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  due_at timestamptz,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_milestones_project_owner FOREIGN KEY (project_course_id, user_id) REFERENCES public.projects_courses(id, user_id) ON DELETE CASCADE
);

create index if not exists idx_milestones_project ON public.milestones (user_id, project_course_id, sort_order);

drop trigger if exists trg_milestones_updated_at on public.milestones;
CREATE TRIGGER trg_milestones_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Extend Tasks with Academic/General links & Priority inputs
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS subject_id uuid,
  ADD COLUMN IF NOT EXISTS module_id uuid,
  ADD COLUMN IF NOT EXISTS topic_id uuid,
  ADD COLUMN IF NOT EXISTS project_course_id uuid,
  ADD COLUMN IF NOT EXISTS difficulty smallint NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS user_importance text NOT NULL DEFAULT 'important' CHECK (user_importance IN ('critical', 'important', 'optional')),
  ADD COLUMN IF NOT EXISTS visual_key text NOT NULL DEFAULT 'general';

do $fix$ begin
ALTER TABLE public.tasks
  ADD CONSTRAINT fk_tasks_subject_owner FOREIGN KEY (subject_id, user_id) REFERENCES public.subjects(id, user_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_tasks_module_owner FOREIGN KEY (module_id, user_id) REFERENCES public.modules(id, user_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_tasks_topic_owner FOREIGN KEY (topic_id, user_id) REFERENCES public.topics(id, user_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_tasks_project_owner FOREIGN KEY (project_course_id, user_id) REFERENCES public.projects_courses(id, user_id) ON DELETE SET NULL;
exception when duplicate_object or duplicate_table then null;
end $fix$;

-- 5. Reminders, Push Subscriptions, Notification Outbox
do $fix$ begin
ALTER TABLE public.schedule_entries
  ADD CONSTRAINT uq_schedule_entries_id_user UNIQUE (id, user_id);
exception when duplicate_object or duplicate_table then null;
end $fix$;

create table if not exists public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id uuid,
  schedule_entry_id uuid,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  domain text NOT NULL DEFAULT 'general' CHECK (domain IN ('academic', 'general')),
  fire_at timestamptz NOT NULL,
  channel_preferences jsonb NOT NULL DEFAULT '{"in_app":true,"push":true}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'snoozed', 'dismissed', 'failed')),
  snoozed_until timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_reminders_single_target CHECK (num_nonnulls(task_id, schedule_entry_id) <= 1),
  CONSTRAINT fk_reminders_task_owner FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE CASCADE,
  CONSTRAINT fk_reminders_entry_owner FOREIGN KEY (schedule_entry_id, user_id) REFERENCES public.schedule_entries(id, user_id) ON DELETE CASCADE
);

-- Need unique (id, user_id) on schedule_entries for composite FK above
-- Note: add uq_schedule_entries_id_user before fk_reminders_entry_owner? Let's ensure uq exists!
create index if not exists idx_reminders_user_status_fire ON public.reminders (user_id, status, fire_at);
create index if not exists idx_reminders_due_dispatch ON public.reminders (status, fire_at) WHERE status IN ('pending', 'snoozed');

drop trigger if exists trg_reminders_updated_at on public.reminders;
CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

create table if not exists public.notification_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  device_label text NOT NULL DEFAULT 'Browser',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  disabled_at timestamptz,
  CONSTRAINT uq_notification_sub_user_endpoint UNIQUE (user_id, endpoint)
);

create index if not exists idx_notif_subs_user_active ON public.notification_subscriptions (user_id) WHERE disabled_at IS NULL;

create table if not exists public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_id uuid NOT NULL REFERENCES public.reminders(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.notification_subscriptions(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'retrying', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

create index if not exists idx_outbox_dispatch ON public.notification_outbox (status, next_attempt_at) WHERE status IN ('pending', 'retrying');
create index if not exists idx_outbox_user_created ON public.notification_outbox (user_id, created_at DESC);

drop trigger if exists trg_notification_outbox_updated_at on public.notification_outbox;
CREATE TRIGGER trg_notification_outbox_updated_at
  BEFORE UPDATE ON public.notification_outbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- Row Level Security (RLS) for P2 Tables
-- =========================================================

ALTER TABLE public.academic_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;

-- Helper macro pattern via explicit policies
drop policy if exists academic_terms_select_own on public.academic_terms;
CREATE POLICY academic_terms_select_own ON public.academic_terms FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists academic_terms_insert_own on public.academic_terms;
CREATE POLICY academic_terms_insert_own ON public.academic_terms FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists academic_terms_update_own on public.academic_terms;
CREATE POLICY academic_terms_update_own ON public.academic_terms FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists academic_terms_delete_own on public.academic_terms;
CREATE POLICY academic_terms_delete_own ON public.academic_terms FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists subjects_select_own on public.subjects;
CREATE POLICY subjects_select_own ON public.subjects FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists subjects_insert_own on public.subjects;
CREATE POLICY subjects_insert_own ON public.subjects FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists subjects_update_own on public.subjects;
CREATE POLICY subjects_update_own ON public.subjects FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists subjects_delete_own on public.subjects;
CREATE POLICY subjects_delete_own ON public.subjects FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists modules_select_own on public.modules;
CREATE POLICY modules_select_own ON public.modules FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists modules_insert_own on public.modules;
CREATE POLICY modules_insert_own ON public.modules FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists modules_update_own on public.modules;
CREATE POLICY modules_update_own ON public.modules FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists modules_delete_own on public.modules;
CREATE POLICY modules_delete_own ON public.modules FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists topics_select_own on public.topics;
CREATE POLICY topics_select_own ON public.topics FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists topics_insert_own on public.topics;
CREATE POLICY topics_insert_own ON public.topics FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists topics_update_own on public.topics;
CREATE POLICY topics_update_own ON public.topics FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists topics_delete_own on public.topics;
CREATE POLICY topics_delete_own ON public.topics FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists projects_courses_select_own on public.projects_courses;
CREATE POLICY projects_courses_select_own ON public.projects_courses FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists projects_courses_insert_own on public.projects_courses;
CREATE POLICY projects_courses_insert_own ON public.projects_courses FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists projects_courses_update_own on public.projects_courses;
CREATE POLICY projects_courses_update_own ON public.projects_courses FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists projects_courses_delete_own on public.projects_courses;
CREATE POLICY projects_courses_delete_own ON public.projects_courses FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists milestones_select_own on public.milestones;
CREATE POLICY milestones_select_own ON public.milestones FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists milestones_insert_own on public.milestones;
CREATE POLICY milestones_insert_own ON public.milestones FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists milestones_update_own on public.milestones;
CREATE POLICY milestones_update_own ON public.milestones FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists milestones_delete_own on public.milestones;
CREATE POLICY milestones_delete_own ON public.milestones FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists reminders_select_own on public.reminders;
CREATE POLICY reminders_select_own ON public.reminders FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists reminders_insert_own on public.reminders;
CREATE POLICY reminders_insert_own ON public.reminders FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists reminders_update_own on public.reminders;
CREATE POLICY reminders_update_own ON public.reminders FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists reminders_delete_own on public.reminders;
CREATE POLICY reminders_delete_own ON public.reminders FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists notification_subscriptions_select_own on public.notification_subscriptions;
CREATE POLICY notification_subscriptions_select_own ON public.notification_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists notification_subscriptions_insert_own on public.notification_subscriptions;
CREATE POLICY notification_subscriptions_insert_own ON public.notification_subscriptions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists notification_subscriptions_update_own on public.notification_subscriptions;
CREATE POLICY notification_subscriptions_update_own ON public.notification_subscriptions FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists notification_subscriptions_delete_own on public.notification_subscriptions;
CREATE POLICY notification_subscriptions_delete_own ON public.notification_subscriptions FOR DELETE TO authenticated USING (user_id = auth.uid());

drop policy if exists notification_outbox_select_own on public.notification_outbox;
CREATE POLICY notification_outbox_select_own ON public.notification_outbox FOR SELECT TO authenticated USING (user_id = auth.uid());

-- =========================================================
-- Atomic RPCs for P2
-- =========================================================

-- Create subject + 5 default modules atomically (Sec 5.5)
CREATE OR REPLACE FUNCTION public.create_subject_with_modules(
  p_name text,
  p_term_id uuid DEFAULT NULL,
  p_exam_at timestamptz DEFAULT NULL,
  p_difficulty smallint DEFAULT 3,
  p_priority_override text DEFAULT NULL,
  p_target_grade text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_module_titles text[] DEFAULT ARRAY['Module 1', 'Module 2', 'Module 3', 'Module 4', 'Module 5']
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_subject public.subjects;
  v_idx integer := 1;
  v_title text;
  v_modules jsonb := '[]'::jsonb;
  v_mod public.modules;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.subjects (
    user_id, term_id, name, exam_at, difficulty, priority_override, target_grade, notes
  )
  VALUES (
    v_uid, p_term_id, trim(p_name), p_exam_at, p_difficulty, p_priority_override, p_target_grade, p_notes
  )
  RETURNING * INTO v_subject;

  FOREACH v_title IN ARRAY p_module_titles LOOP
    INSERT INTO public.modules (user_id, subject_id, title, sort_order, difficulty)
    VALUES (v_uid, v_subject.id, trim(v_title), v_idx, p_difficulty)
    RETURNING * INTO v_mod;
    v_modules := v_modules || jsonb_build_array(to_jsonb(v_mod));
    v_idx := v_idx + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'subject', to_jsonb(v_subject),
    'modules', v_modules
  );
END;
$$;

-- Server-only scheduler claim RPC: locks due reminders, generates idempotent outbox items per active subscription
CREATE OR REPLACE FUNCTION public.claim_due_reminders(p_limit integer DEFAULT 50)
RETURNS SETOF public.notification_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rem public.reminders;
  v_sub public.notification_subscriptions;
  v_idem text;
BEGIN
  FOR v_rem IN
    SELECT *
    FROM public.reminders
    WHERE (
      (status = 'pending' AND fire_at <= now())
      OR (status = 'snoozed' AND snoozed_until IS NOT NULL AND snoozed_until <= now())
    )
    ORDER BY fire_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  LOOP
    FOR v_sub IN
      SELECT *
      FROM public.notification_subscriptions
      WHERE user_id = v_rem.user_id
        AND disabled_at IS NULL
    LOOP
      v_idem := v_rem.id::text || ':' || v_sub.id::text || ':' || to_char(COALESCE(v_rem.snoozed_until, v_rem.fire_at) AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISS');

      INSERT INTO public.notification_outbox (
        user_id, reminder_id, subscription_id, idempotency_key, payload, status, next_attempt_at
      )
      VALUES (
        v_rem.user_id,
        v_rem.id,
        v_sub.id,
        v_idem,
        jsonb_build_object(
          'title', v_rem.title,
          'domain', v_rem.domain,
          'reminder_id', v_rem.id,
          'task_id', v_rem.task_id,
          'schedule_entry_id', v_rem.schedule_entry_id,
          'url', CASE
            WHEN v_rem.task_id IS NOT NULL THEN '/tasks'
            WHEN v_rem.schedule_entry_id IS NOT NULL THEN '/calendar'
            ELSE '/reminders'
          END
        ),
        'pending',
        now()
      )
      ON CONFLICT (idempotency_key) DO NOTHING;
    END LOOP;

    UPDATE public.reminders
    SET status = 'sent', sent_at = COALESCE(sent_at, now())
    WHERE id = v_rem.id;
  END LOOP;

  RETURN QUERY
  SELECT *
  FROM public.notification_outbox
  WHERE status IN ('pending', 'retrying')
    AND next_attempt_at <= now()
  ORDER BY next_attempt_at ASC
  LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_reminders(integer) FROM PUBLIC, anon, authenticated;

-- Seed 5 non-gendered lifestyle starter routine templates (Sec 5.2, 6.5)
INSERT INTO public.routine_templates_catalog (slug, title, description, audience_label, activity_definition)
VALUES
  (
    'college-student',
    'College Student',
    'Balanced morning prep, focused study blocks, meals, movement, and evening wind-down.',
    'Academic & Study',
    '[
      {"title":"Morning Wake-up & Hydration","domain":"general","category":"routine","weekdays":[1,2,3,4,5,6,0],"local_start_time":"07:00","local_end_time":"07:30"},
      {"title":"Focused Academic Study Block","domain":"academic","category":"study","weekdays":[1,2,3,4,5],"local_start_time":"17:00","local_end_time":"18:30"},
      {"title":"Evening Walk or Exercise","domain":"general","category":"fitness","weekdays":[1,3,5],"local_start_time":"18:45","local_end_time":"19:30"},
      {"title":"Sleep & Rest Block","domain":"general","category":"sleep","weekdays":[1,2,3,4,5,6,0],"local_start_time":"23:00","local_end_time":"23:59"}
    ]'::jsonb
  ),
  (
    'working-professional',
    'Working Professional',
    'Focused deep work hours, lunch recharge, skill growth, and protected evening rest.',
    'Career & Balance',
    '[
      {"title":"Morning Planning & Breakfast","domain":"general","category":"routine","weekdays":[1,2,3,4,5],"local_start_time":"08:00","local_end_time":"08:45"},
      {"title":"Deep Work Block","domain":"general","category":"work","weekdays":[1,2,3,4,5],"local_start_time":"09:30","local_end_time":"12:00"},
      {"title":"Skill Upskilling / Reading","domain":"general","category":"course","weekdays":[2,4],"local_start_time":"19:00","local_end_time":"20:00"}
    ]'::jsonb
  ),
  (
    'fitness-wellness',
    'Fitness & Wellness',
    'Consistent movement, hydration, meal prep, and recovery sleep blocks.',
    'Health & Energy',
    '[
      {"title":"Morning Mobility & Walk","domain":"general","category":"fitness","weekdays":[1,2,3,4,5,6],"local_start_time":"06:30","local_end_time":"07:15"},
      {"title":"Strength / Sport Session","domain":"general","category":"badminton","weekdays":[1,3,5],"local_start_time":"18:00","local_end_time":"19:00"},
      {"title":"Evening Stretch & Wind-down","domain":"general","category":"rest","weekdays":[1,2,3,4,5,6,0],"local_start_time":"21:30","local_end_time":"22:00"}
    ]'::jsonb
  ),
  (
    'home-personal',
    'Home & Personal',
    'Structured household upkeep, errands, meal windows, and personal hobby time.',
    'Everyday Life',
    '[
      {"title":"Morning Tidy & Meal Prep","domain":"general","category":"household","weekdays":[1,2,3,4,5,6],"local_start_time":"08:00","local_end_time":"09:00"},
      {"title":"Errands & Appointments Window","domain":"general","category":"errand","weekdays":[3,6],"local_start_time":"11:00","local_end_time":"12:30"},
      {"title":"Personal Hobby & Reading","domain":"general","category":"hobby","weekdays":[2,4,0],"local_start_time":"19:30","local_end_time":"20:30"}
    ]'::jsonb
  ),
  (
    'freelancer',
    'Freelancer & Creator',
    'Client project sprints, admin review, coding/learning blocks, and flexible breaks.',
    'Independent Work',
    '[
      {"title":"Client Delivery Sprint","domain":"general","category":"project","weekdays":[1,2,3,4,5],"local_start_time":"09:00","local_end_time":"12:00"},
      {"title":"Portfolio / Coding Practice","domain":"general","category":"coding","weekdays":[1,3,5],"local_start_time":"15:00","local_end_time":"16:30"},
      {"title":"Weekly Finance & Invoice Check","domain":"general","category":"errand","weekdays":[5],"local_start_time":"17:00","local_end_time":"17:45"}
    ]'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;

-- 0003_p3_advanced_admin.sql
-- P3 Advanced Capabilities: Smart Exam Study Plans, Curated Assets, Safe History Retention,
-- Atomic Study Plan Approval RPC, and Admin Catalog Controls.

-- 1. Study Plans (Draft -> Approved exam preparation schedules)
create table if not exists public.study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL,
  exam_schedule_entry_id uuid,
  revision_buffer_days smallint NOT NULL DEFAULT 1 CHECK (revision_buffer_days >= 0 AND revision_buffer_days <= 30),
  no_study_on_exam_day boolean NOT NULL DEFAULT true,
  allow_exam_day_review boolean NOT NULL DEFAULT false,
  daily_study_limit_minutes integer NOT NULL DEFAULT 240 CHECK (daily_study_limit_minutes BETWEEN 30 AND 720),
  draft_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'superseded', 'archived')),
  generated_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_study_plans_subject_owner FOREIGN KEY (subject_id, user_id) REFERENCES public.subjects(id, user_id) ON DELETE CASCADE,
  CONSTRAINT fk_study_plans_entry_owner FOREIGN KEY (exam_schedule_entry_id, user_id) REFERENCES public.schedule_entries(id, user_id) ON DELETE SET NULL
);

create index if not exists idx_study_plans_user_subject ON public.study_plans (user_id, subject_id, status);

drop trigger if exists trg_study_plans_updated_at on public.study_plans;
CREATE TRIGGER trg_study_plans_updated_at
  BEFORE UPDATE ON public.study_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;

drop policy if exists study_plans_select_own on public.study_plans;
CREATE POLICY study_plans_select_own ON public.study_plans FOR SELECT TO authenticated USING (user_id = auth.uid());
drop policy if exists study_plans_insert_own on public.study_plans;
CREATE POLICY study_plans_insert_own ON public.study_plans FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
drop policy if exists study_plans_update_own on public.study_plans;
CREATE POLICY study_plans_update_own ON public.study_plans FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
drop policy if exists study_plans_delete_own on public.study_plans;
CREATE POLICY study_plans_delete_own ON public.study_plans FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 2. Curated Reusable Assets Catalog (Admin-managed allowlist)
create table if not exists public.curated_assets (
  key text PRIMARY KEY,
  label text NOT NULL,
  emoji text NOT NULL,
  illustration_path text NOT NULL,
  accent text NOT NULL,
  default_domain text NOT NULL CHECK (default_domain IN ('academic', 'general')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

drop trigger if exists trg_curated_assets_updated_at on public.curated_assets;
CREATE TRIGGER trg_curated_assets_updated_at
  BEFORE UPDATE ON public.curated_assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.curated_assets ENABLE ROW LEVEL SECURITY;

drop policy if exists curated_assets_select_active on public.curated_assets;
CREATE POLICY curated_assets_select_active ON public.curated_assets
  FOR SELECT TO authenticated
  USING (is_active = true);

INSERT INTO public.curated_assets (key, label, emoji, illustration_path, accent, default_domain)
VALUES
  ('study', 'Study', '📚', '/illustrations/study.svg', 'indigo', 'academic'),
  ('exam', 'Exam & Revision', '📝', '/illustrations/exam.svg', 'violet', 'academic'),
  ('coding', 'Coding & DSA', '💻', '/illustrations/coding.svg', 'teal', 'general'),
  ('course', 'Online Course', '🎓', '/illustrations/study.svg', 'sky', 'general'),
  ('project', 'Project', '🚀', '/illustrations/project.svg', 'emerald', 'general'),
  ('fitness', 'Exercise & Walk', '🏃', '/illustrations/fitness.svg', 'amber', 'general'),
  ('badminton', 'Badminton & Sports', '🏸', '/illustrations/fitness.svg', 'lime', 'general'),
  ('meal', 'Meals & Hydration', '🍽️', '/illustrations/routine.svg', 'orange', 'general'),
  ('sleep', 'Sleep & Rest', '🌙', '/illustrations/routine.svg', 'slate', 'general'),
  ('errand', 'Errands & Household', '🧺', '/illustrations/routine.svg', 'cyan', 'general'),
  ('hobby', 'Hobby & Creative', '🎨', '/illustrations/project.svg', 'pink', 'general'),
  ('general', 'General Task', '✅', '/illustrations/routine.svg', 'teal', 'general')
ON CONFLICT (key) DO NOTHING;

-- 3. Atomic Study Plan Approval RPC (Sec 7.3 step 16, Sec 10.2)
CREATE OR REPLACE FUNCTION public.approve_study_plan(
  p_plan_id uuid,
  p_sessions jsonb,
  p_replace_future boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan public.study_plans;
  v_item jsonb;
  v_inserted_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_plan
  FROM public.study_plans
  WHERE id = p_plan_id AND user_id = v_uid
  FOR UPDATE;

  IF v_plan.id IS NULL THEN
    RAISE EXCEPTION 'PLAN_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  -- Mark previous approved plans for this subject as superseded
  UPDATE public.study_plans
  SET status = 'superseded'
  WHERE user_id = v_uid
    AND subject_id = v_plan.subject_id
    AND id <> v_plan.id
    AND status = 'approved';

  -- When regenerating, preserve ALL completed sessions and fixed commitments; only remove uncompleted future exam_plan slots
  IF p_replace_future THEN
    DELETE FROM public.schedule_entries
    WHERE user_id = v_uid
      AND source = 'exam_plan'
      AND status = 'scheduled'
      AND starts_at > now()
      AND location_notes LIKE ('plan_subject:' || v_plan.subject_id::text || '%');
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_sessions, '[]'::jsonb)) LOOP
    INSERT INTO public.schedule_entries (
      user_id,
      title,
      kind,
      domain,
      location_notes,
      starts_at,
      ends_at,
      timezone,
      status,
      source
    )
    VALUES (
      v_uid,
      COALESCE(v_item ->> 'title', 'Study Session'),
      COALESCE(v_item ->> 'kind', 'study'),
      'academic',
      'plan_subject:' || v_plan.subject_id::text || COALESCE(' | ' || (v_item ->> 'notes'), ''),
      (v_item ->> 'starts_at')::timestamptz,
      (v_item ->> 'ends_at')::timestamptz,
      COALESCE(v_item ->> 'timezone', 'UTC'),
      'scheduled',
      'exam_plan'
    );
    v_inserted_count := v_inserted_count + 1;
  END LOOP;

  UPDATE public.study_plans
  SET status = 'approved',
      approved_at = now()
  WHERE id = v_plan.id AND user_id = v_uid;

  RETURN jsonb_build_object(
    'plan_id', v_plan.id,
    'approved_at', now(),
    'inserted_sessions', v_inserted_count
  );
END;
$$;

-- 4. Safe History Retention Cleanup RPC (Sec 14.3, AC-13)
-- Never deletes active recurring templates, future events, open tasks, or active study plans.
-- Retention age is strictly computed from completed_at (tasks) or ends_at (expired events).
CREATE OR REPLACE FUNCTION public.run_history_retention_cleanup(
  p_dry_run boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rules jsonb;
  v_tasks_rule text;
  v_events_rule text;
  v_reminders_rule text;
  v_task_days integer := NULL;
  v_event_days integer := NULL;
  v_rem_days integer := NULL;
  v_tasks_count integer := 0;
  v_events_count integer := 0;
  v_reminders_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  SELECT retention_rules INTO v_rules
  FROM public.user_preferences
  WHERE user_id = v_uid;

  v_tasks_rule := COALESCE(v_rules ->> 'tasks', 'never');
  v_events_rule := COALESCE(v_rules ->> 'events', 'never');
  v_reminders_rule := COALESCE(v_rules ->> 'reminders', 'never');

  IF v_tasks_rule ~ '^\d+$' THEN v_task_days := GREATEST(1, v_tasks_rule::integer); END IF;
  IF v_events_rule ~ '^\d+$' THEN v_event_days := GREATEST(1, v_events_rule::integer); END IF;
  IF v_reminders_rule ~ '^\d+$' THEN v_rem_days := GREATEST(1, v_reminders_rule::integer); END IF;

  -- Terminal tasks only (completed, skipped, cancelled) with terminal timestamp past retention
  IF v_task_days IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT count(*) INTO v_tasks_count
      FROM public.tasks
      WHERE user_id = v_uid
        AND status IN ('completed', 'skipped', 'cancelled')
        AND COALESCE(completed_at, updated_at) < now() - make_interval(days => v_task_days);
    ELSE
      DELETE FROM public.tasks
      WHERE user_id = v_uid
        AND status IN ('completed', 'skipped', 'cancelled')
        AND COALESCE(completed_at, updated_at) < now() - make_interval(days => v_task_days);
      GET DIAGNOSTICS v_tasks_count = ROW_COUNT;
    END IF;
  END IF;

  -- Past one-time events or terminal past schedule entries only (NEVER future entries or templates)
  IF v_event_days IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT count(*) INTO v_events_count
      FROM public.schedule_entries
      WHERE user_id = v_uid
        AND ends_at < now() - make_interval(days => v_event_days)
        AND (
          template_id IS NULL
          OR status IN ('completed', 'missed', 'skipped', 'cancelled', 'archived')
        );
    ELSE
      DELETE FROM public.schedule_entries
      WHERE user_id = v_uid
        AND ends_at < now() - make_interval(days => v_event_days)
        AND (
          template_id IS NULL
          OR status IN ('completed', 'missed', 'skipped', 'cancelled', 'archived')
        );
      GET DIAGNOSTICS v_events_count = ROW_COUNT;
    END IF;
  END IF;

  -- Terminal reminders only (sent/dismissed/failed)
  IF v_rem_days IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT count(*) INTO v_reminders_count
      FROM public.reminders
      WHERE user_id = v_uid
        AND status IN ('sent', 'dismissed', 'failed')
        AND COALESCE(sent_at, updated_at) < now() - make_interval(days => v_rem_days);
    ELSE
      DELETE FROM public.reminders
      WHERE user_id = v_uid
        AND status IN ('sent', 'dismissed', 'failed')
        AND COALESCE(sent_at, updated_at) < now() - make_interval(days => v_rem_days);
      GET DIAGNOSTICS v_reminders_count = ROW_COUNT;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'dry_run', p_dry_run,
    'eligible_tasks', v_tasks_count,
    'eligible_events', v_events_count,
    'eligible_reminders', v_reminders_count
  );
END;
$$;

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

-- 0005_ui_ux_v2_fields.sql
-- UI/UX & Animation Specification v2.0 schema additions:
-- 1) profiles.gender ('male' | 'female'), onboarding_step & onboarding_draft (saved multi-step progress)
-- 2) subjects.color & subjects.icon for customizable subject cards
-- 3) user_preferences.academic_defaults, scheduling_defaults, custom_categories
-- 4) Updated handle_new_user() to capture gender from registration metadata

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS gender text CHECK (gender IS NULL OR gender IN ('male', 'female')),
  ADD COLUMN IF NOT EXISTS onboarding_step smallint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS onboarding_draft jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.subjects
  ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT 'indigo',
  ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'book';

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS academic_defaults jsonb NOT NULL DEFAULT '{"default_module_count":5}'::jsonb,
  ADD COLUMN IF NOT EXISTS scheduling_defaults jsonb NOT NULL DEFAULT '{"sleep_start":"23:00","sleep_end":"07:00","break_minutes":10,"daily_max_minutes":360}'::jsonb,
  ADD COLUMN IF NOT EXISTS custom_categories jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Update handle_new_user trigger function to persist display_name & gender from signup metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gender text := LOWER(NULLIF(trim(NEW.raw_user_meta_data ->> 'gender'), ''));
BEGIN
  IF v_gender NOT IN ('male', 'female') THEN
    v_gender := NULL;
  END IF;

  INSERT INTO public.profiles (id, display_name, gender)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', ''),
    v_gender
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;


insert into public.profiles (id, display_name) select id, coalesce(raw_user_meta_data->>'display_name','') from auth.users on conflict (id) do nothing;
insert into public.user_preferences (user_id) select id from auth.users on conflict (user_id) do nothing;
notify pgrst, 'reload schema';
