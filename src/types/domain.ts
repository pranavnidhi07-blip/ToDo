export type Domain = "academic" | "general";
export type Priority = "high" | "medium" | "low";
export type UserImportance = "critical" | "important" | "optional";
export type TaskStatus = "not_started" | "in_progress" | "completed" | "skipped" | "cancelled";
export type TaskSource = "manual" | "schedule" | "routine" | "exam_plan";
export type DisplayMode = "day" | "night";
export type VisualProfile = "feminine" | "masculine" | "neutral";
export type ScheduleKind =
  | "event"
  | "task_session"
  | "routine"
  | "lecture"
  | "lab"
  | "study"
  | "practice"
  | "revision"
  | "mock_test"
  | "protected";
export type ScheduleStatus =
  | "scheduled"
  | "in_progress"
  | "completed"
  | "missed"
  | "skipped"
  | "cancelled"
  | "archived";

export type Gender = "male" | "female";

export interface Profile {
  id: string;
  display_name: string;
  avatar_path: string | null;
  timezone: string;
  locale: string;
  week_starts_on: number;
  gender?: Gender | null;
  onboarding_step?: number;
  onboarding_draft?: Record<string, unknown>;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export interface AccessibilitySettings {
  reduced_motion: boolean;
  high_contrast: boolean;
}

export interface NotificationDefaults {
  academic: boolean;
  general: boolean;
  tasks: boolean;
  exams: boolean;
  events: boolean;
  daily_summaries: boolean;
}

export interface CustomCategory {
  id: string;
  label: string;
  color: string;
  icon: string;
}

export interface UserPreferences {
  user_id: string;
  display_mode: DisplayMode;
  visual_profile: VisualProfile;
  quiet_hours: QuietHours;
  accessibility_settings: AccessibilitySettings;
  notification_defaults: NotificationDefaults;
  retention_rules: Record<string, string>;
  academic_defaults?: { default_module_count: number };
  scheduling_defaults?: {
    sleep_start: string;
    sleep_end: string;
    break_minutes: number;
    daily_max_minutes: number;
  };
  custom_categories?: CustomCategory[];
  created_at: string;
  updated_at: string;
}

export interface TaskChecklistItem {
  id: string;
  task_id: string;
  user_id: string;
  label: string;
  is_done: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TaskRecord {
  id: string;
  user_id: string;
  domain: Domain;
  title: string;
  description: string | null;
  category: string;
  priority_suggested: Priority;
  priority_override: Priority | null;
  priority_reason: string | null;
  status: TaskStatus;
  due_at: string | null;
  estimated_minutes: number | null;
  completed_at: string | null;
  archived_at: string | null;
  source: TaskSource;
  subject_id?: string | null;
  module_id?: string | null;
  topic_id?: string | null;
  project_course_id?: string | null;
  difficulty?: number;
  user_importance?: UserImportance;
  visual_key?: string;
  created_at: string;
  updated_at: string;
  checklist_items?: TaskChecklistItem[];
  schedule_entries?: ScheduleEntryRecord[];
}

export interface ScheduleTemplateRecord {
  id: string;
  user_id: string;
  title: string;
  domain: Domain;
  category: string;
  recurrence_rule: string;
  weekdays: number[];
  local_start_time: string;
  local_end_time: string;
  timezone: string;
  active_from: string;
  active_until: string | null;
  is_active: boolean;
  is_paused?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ScheduleEntryRecord {
  id: string;
  user_id: string;
  template_id: string | null;
  task_id: string | null;
  title: string;
  kind: ScheduleKind;
  domain: Domain;
  location_notes: string | null;
  starts_at: string;
  ends_at: string;
  status: ScheduleStatus;
  timezone: string;
  occurrence_key: string | null;
  source: "manual" | "task" | "routine" | "exam_plan" | "recovery";
  created_at: string;
  updated_at: string;
}

export interface RoutineActivityTemplate {
  title: string;
  domain: Domain;
  category: string;
  weekdays: number[];
  local_start_time: string;
  local_end_time: string;
}

export interface RoutineCatalogItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  audience_label: string;
  activity_definition: RoutineActivityTemplate[];
}

export interface AcademicTerm {
  id: string;
  user_id: string;
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  is_current: boolean;
}

export interface TopicRecord {
  id: string;
  user_id: string;
  module_id: string;
  parent_topic_id: string | null;
  title: string;
  status: "not_started" | "in_progress" | "completed";
  difficulty: number;
  estimated_minutes: number;
  target_at: string | null;
  revision_status: "none" | "needs_revision" | "revised";
  notes: string | null;
}

export interface ModuleRecord {
  id: string;
  user_id: string;
  subject_id: string;
  title: string;
  sort_order: number;
  status: "not_started" | "in_progress" | "completed";
  difficulty: number;
  estimated_minutes: number;
  target_at: string | null;
  topics?: TopicRecord[];
}

export interface SubjectRecord {
  id: string;
  user_id: string;
  term_id: string | null;
  name: string;
  exam_at: string | null;
  difficulty: number;
  priority_override: Priority | null;
  target_grade: string | null;
  notes: string | null;
  color?: string;
  icon?: string;
  modules?: ModuleRecord[];
}

export interface MilestoneRecord {
  id: string;
  user_id: string;
  project_course_id: string;
  title: string;
  due_at: string | null;
  status: "not_started" | "in_progress" | "completed";
  sort_order: number;
}

export interface ProjectCourseRecord {
  id: string;
  user_id: string;
  domain: Domain;
  type:
    | "coding_dsa"
    | "online_course"
    | "personal_project"
    | "hackathon"
    | "sport_fitness"
    | "hobby"
    | "other";
  title: string;
  provider_name: string | null;
  target_at: string | null;
  status: "not_started" | "in_progress" | "completed" | "paused";
  progress_percent: number;
  problems_solved_count: number;
  lessons_completed_count: number;
  notes: string | null;
  milestones?: MilestoneRecord[];
}

export interface ReminderRecord {
  id: string;
  user_id: string;
  task_id: string | null;
  schedule_entry_id: string | null;
  title: string;
  domain: Domain;
  fire_at: string;
  channel_preferences: { in_app: boolean; push: boolean };
  status: "pending" | "sent" | "snoozed" | "dismissed" | "failed";
  snoozed_until: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface NotificationSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  device_label: string;
  created_at: string;
  last_seen_at: string;
  disabled_at: string | null;
}

export function getEffectivePriority(
  task: Pick<TaskRecord, "priority_override" | "priority_suggested">
): Priority {
  return task.priority_override ?? task.priority_suggested;
}

export function isTaskOverdue(
  task: Pick<TaskRecord, "due_at" | "status">,
  now: Date = new Date()
): boolean {
  if (!task.due_at) return false;
  if (task.status === "completed" || task.status === "skipped" || task.status === "cancelled") {
    return false;
  }
  return new Date(task.due_at).getTime() < now.getTime();
}
