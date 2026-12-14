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
