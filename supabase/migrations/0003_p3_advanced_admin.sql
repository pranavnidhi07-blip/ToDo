-- 0003_p3_advanced_admin.sql
-- P3 Advanced Capabilities: Smart Exam Study Plans, Curated Assets, Safe History Retention,
-- Atomic Study Plan Approval RPC, and Admin Catalog Controls.

-- 1. Study Plans (Draft -> Approved exam preparation schedules)
CREATE TABLE public.study_plans (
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

CREATE INDEX idx_study_plans_user_subject ON public.study_plans (user_id, subject_id, status);

CREATE TRIGGER trg_study_plans_updated_at
  BEFORE UPDATE ON public.study_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY study_plans_select_own ON public.study_plans FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY study_plans_insert_own ON public.study_plans FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY study_plans_update_own ON public.study_plans FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY study_plans_delete_own ON public.study_plans FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 2. Curated Reusable Assets Catalog (Admin-managed allowlist)
CREATE TABLE public.curated_assets (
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

CREATE TRIGGER trg_curated_assets_updated_at
  BEFORE UPDATE ON public.curated_assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.curated_assets ENABLE ROW LEVEL SECURITY;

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
