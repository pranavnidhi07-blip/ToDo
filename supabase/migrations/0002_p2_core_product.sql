-- 0002_p2_core_product.sql
-- P2 Core Product: Routine Templates Catalog, Academic System, General Activities,
-- Reminders, Push Subscriptions, Notification Outbox, RLS Policies & Atomic RPCs.

-- 1. Routine Templates Catalog (Publicly readable to authenticated users when published)
CREATE TABLE public.routine_templates_catalog (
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

CREATE TRIGGER trg_routine_templates_catalog_updated_at
  BEFORE UPDATE ON public.routine_templates_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.routine_templates_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY routine_catalog_select_published ON public.routine_templates_catalog
  FOR SELECT TO authenticated
  USING (is_published = true);

-- Allow pausing recurring schedule templates without losing history
ALTER TABLE public.schedule_templates
  ADD COLUMN IF NOT EXISTS is_paused boolean NOT NULL DEFAULT false;

-- 2. Academic Terms, Subjects, Modules, Topics
CREATE TABLE public.academic_terms (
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

CREATE TRIGGER trg_academic_terms_updated_at
  BEFORE UPDATE ON public.academic_terms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.subjects (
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

CREATE INDEX idx_subjects_user_exam ON public.subjects (user_id, exam_at);

CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.modules (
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

CREATE INDEX idx_modules_subject_order ON public.modules (user_id, subject_id, sort_order);

CREATE TRIGGER trg_modules_updated_at
  BEFORE UPDATE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.topics (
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

CREATE INDEX idx_topics_module ON public.topics (user_id, module_id);

CREATE TRIGGER trg_topics_updated_at
  BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. General Activities: Projects & Courses + Milestones
CREATE TABLE public.projects_courses (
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

CREATE INDEX idx_projects_courses_user ON public.projects_courses (user_id, status);

CREATE TRIGGER trg_projects_courses_updated_at
  BEFORE UPDATE ON public.projects_courses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.milestones (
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

CREATE INDEX idx_milestones_project ON public.milestones (user_id, project_course_id, sort_order);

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

ALTER TABLE public.tasks
  ADD CONSTRAINT fk_tasks_subject_owner FOREIGN KEY (subject_id, user_id) REFERENCES public.subjects(id, user_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_tasks_module_owner FOREIGN KEY (module_id, user_id) REFERENCES public.modules(id, user_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_tasks_topic_owner FOREIGN KEY (topic_id, user_id) REFERENCES public.topics(id, user_id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_tasks_project_owner FOREIGN KEY (project_course_id, user_id) REFERENCES public.projects_courses(id, user_id) ON DELETE SET NULL;

-- 5. Reminders, Push Subscriptions, Notification Outbox
ALTER TABLE public.schedule_entries
  ADD CONSTRAINT uq_schedule_entries_id_user UNIQUE (id, user_id);

CREATE TABLE public.reminders (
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
CREATE INDEX idx_reminders_user_status_fire ON public.reminders (user_id, status, fire_at);
CREATE INDEX idx_reminders_due_dispatch ON public.reminders (status, fire_at) WHERE status IN ('pending', 'snoozed');

CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.notification_subscriptions (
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

CREATE INDEX idx_notif_subs_user_active ON public.notification_subscriptions (user_id) WHERE disabled_at IS NULL;

CREATE TABLE public.notification_outbox (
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

CREATE INDEX idx_outbox_dispatch ON public.notification_outbox (status, next_attempt_at) WHERE status IN ('pending', 'retrying');
CREATE INDEX idx_outbox_user_created ON public.notification_outbox (user_id, created_at DESC);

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
CREATE POLICY academic_terms_select_own ON public.academic_terms FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY academic_terms_insert_own ON public.academic_terms FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY academic_terms_update_own ON public.academic_terms FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY academic_terms_delete_own ON public.academic_terms FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY subjects_select_own ON public.subjects FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY subjects_insert_own ON public.subjects FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY subjects_update_own ON public.subjects FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY subjects_delete_own ON public.subjects FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY modules_select_own ON public.modules FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY modules_insert_own ON public.modules FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY modules_update_own ON public.modules FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY modules_delete_own ON public.modules FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY topics_select_own ON public.topics FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY topics_insert_own ON public.topics FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY topics_update_own ON public.topics FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY topics_delete_own ON public.topics FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY projects_courses_select_own ON public.projects_courses FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY projects_courses_insert_own ON public.projects_courses FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY projects_courses_update_own ON public.projects_courses FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY projects_courses_delete_own ON public.projects_courses FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY milestones_select_own ON public.milestones FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY milestones_insert_own ON public.milestones FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY milestones_update_own ON public.milestones FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY milestones_delete_own ON public.milestones FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY reminders_select_own ON public.reminders FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reminders_insert_own ON public.reminders FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reminders_update_own ON public.reminders FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY reminders_delete_own ON public.reminders FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY notification_subscriptions_select_own ON public.notification_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY notification_subscriptions_insert_own ON public.notification_subscriptions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY notification_subscriptions_update_own ON public.notification_subscriptions FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY notification_subscriptions_delete_own ON public.notification_subscriptions FOR DELETE TO authenticated USING (user_id = auth.uid());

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
