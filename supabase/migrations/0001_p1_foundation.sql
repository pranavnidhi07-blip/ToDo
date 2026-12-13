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
CREATE TABLE public.profiles (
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

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. User Preferences (1:1 with auth.users)
CREATE TABLE public.user_preferences (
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

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Tasks
CREATE TABLE public.tasks (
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

CREATE INDEX idx_tasks_user_status_due ON public.tasks (user_id, status, due_at);
CREATE INDEX idx_tasks_user_domain_priority ON public.tasks (user_id, domain, priority_suggested);
CREATE INDEX idx_tasks_user_created ON public.tasks (user_id, created_at DESC);

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Task Checklist Items
CREATE TABLE public.task_checklist_items (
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

CREATE INDEX idx_checklist_task ON public.task_checklist_items (user_id, task_id, sort_order);

CREATE TRIGGER trg_task_checklist_items_updated_at
  BEFORE UPDATE ON public.task_checklist_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Schedule Templates (Durable recurring definitions)
CREATE TABLE public.schedule_templates (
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

CREATE INDEX idx_schedule_templates_user_active ON public.schedule_templates (user_id, is_active);

CREATE TRIGGER trg_schedule_templates_updated_at
  BEFORE UPDATE ON public.schedule_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Schedule Entries (Reserved time intervals)
CREATE TABLE public.schedule_entries (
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

CREATE UNIQUE INDEX uq_schedule_entries_occurrence
  ON public.schedule_entries (user_id, template_id, occurrence_key)
  WHERE template_id IS NOT NULL AND occurrence_key IS NOT NULL;

CREATE INDEX idx_schedule_entries_user_window ON public.schedule_entries (user_id, starts_at, ends_at);
CREATE INDEX idx_schedule_entries_user_status ON public.schedule_entries (user_id, status, starts_at);
CREATE INDEX idx_schedule_entries_user_task ON public.schedule_entries (user_id, task_id) WHERE task_id IS NOT NULL;

CREATE TRIGGER trg_schedule_entries_updated_at
  BEFORE UPDATE ON public.schedule_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Admin Memberships & Audit Events
CREATE TABLE public.admin_memberships (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_events_created ON public.audit_events (created_at DESC);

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
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY profiles_delete_own ON public.profiles FOR DELETE TO authenticated
  USING (id = auth.uid());

-- User Preferences
CREATE POLICY user_preferences_select_own ON public.user_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY user_preferences_insert_own ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY user_preferences_update_own ON public.user_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY user_preferences_delete_own ON public.user_preferences FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Tasks
CREATE POLICY tasks_select_own ON public.tasks FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY tasks_insert_own ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY tasks_update_own ON public.tasks FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY tasks_delete_own ON public.tasks FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Task Checklist Items
CREATE POLICY task_checklist_select_own ON public.task_checklist_items FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY task_checklist_insert_own ON public.task_checklist_items FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY task_checklist_update_own ON public.task_checklist_items FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY task_checklist_delete_own ON public.task_checklist_items FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Schedule Templates
CREATE POLICY schedule_templates_select_own ON public.schedule_templates FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY schedule_templates_insert_own ON public.schedule_templates FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY schedule_templates_update_own ON public.schedule_templates FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY schedule_templates_delete_own ON public.schedule_templates FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Schedule Entries
CREATE POLICY schedule_entries_select_own ON public.schedule_entries FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY schedule_entries_insert_own ON public.schedule_entries FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY schedule_entries_update_own ON public.schedule_entries FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY schedule_entries_delete_own ON public.schedule_entries FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Admin Memberships: users may only check their own membership row; mutations are service_role only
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
