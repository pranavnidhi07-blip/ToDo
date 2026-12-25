import { z } from "zod";

export const domainSchema = z.enum(["academic", "general"]);
export const prioritySchema = z.enum(["high", "medium", "low"]);
export const userImportanceSchema = z.enum(["critical", "important", "optional"]);
export const taskStatusSchema = z.enum([
  "not_started",
  "in_progress",
  "completed",
  "skipped",
  "cancelled",
]);
export const taskSourceSchema = z.enum(["manual", "schedule", "routine", "exam_plan"]);
export const displayModeSchema = z.enum(["day", "night"]);
export const visualProfileSchema = z.enum(["feminine", "masculine", "neutral"]);
export const scheduleKindSchema = z.enum([
  "event",
  "task_session",
  "routine",
  "lecture",
  "lab",
  "study",
  "practice",
  "revision",
  "mock_test",
  "protected",
]);
export const scheduleStatusSchema = z.enum([
  "scheduled",
  "in_progress",
  "completed",
  "missed",
  "skipped",
  "cancelled",
  "archived",
]);

export function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z
  .string()
  .min(1)
  .max(80)
  .refine(isValidIanaTimezone, "Must be a valid IANA timezone (e.g., Asia/Kolkata)");

export const createTaskSchema = z
  .object({
    domain: domainSchema,
    title: z.string().trim().min(1, "Title is required").max(240),
    description: z.string().max(4000).nullable().optional(),
    category: z.string().trim().min(1).max(60).optional(),
    priority_override: prioritySchema.nullable().optional(),
    due_at: z.string().datetime({ offset: true }).nullable().optional(),
    estimated_minutes: z.number().int().min(1).max(1440).nullable().optional(),
    source: taskSourceSchema.default("manual"),
    difficulty: z.number().int().min(1).max(5).default(3),
    user_importance: userImportanceSchema.default("important"),
    visual_key: z.string().max(40).optional(),
    subject_id: z.string().uuid().nullable().optional(),
    module_id: z.string().uuid().nullable().optional(),
    topic_id: z.string().uuid().nullable().optional(),
    project_course_id: z.string().uuid().nullable().optional(),
    checklist_items: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(240),
          is_done: z.boolean().default(false),
        })
      )
      .max(50)
      .optional(),
    schedule: z
      .object({
        starts_at: z.string().datetime({ offset: true }),
        ends_at: z.string().datetime({ offset: true }),
        timezone: timezoneSchema.default("UTC"),
        kind: scheduleKindSchema.default("task_session"),
        allow_overlap: z.boolean().default(false),
      })
      .optional(),
  })
  .refine(
    (data) => {
      if (!data.schedule) return true;
      return new Date(data.schedule.ends_at) > new Date(data.schedule.starts_at);
    },
    {
      message: "Schedule end time must be after start time",
      path: ["schedule", "ends_at"],
    }
  );

export const updateTaskSchema = z.object({
  domain: domainSchema.optional(),
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(4000).nullable().optional(),
  category: z.string().trim().min(1).max(60).optional(),
  priority_override: prioritySchema.nullable().optional(),
  status: taskStatusSchema.optional(),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
  estimated_minutes: z.number().int().min(1).max(1440).nullable().optional(),
  archived_at: z.string().datetime({ offset: true }).nullable().optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  user_importance: userImportanceSchema.optional(),
  visual_key: z.string().max(40).optional(),
});

export const createScheduleEntrySchema = z
  .object({
    task_id: z.string().uuid().nullable().optional(),
    create_task: z.boolean().optional(),
    title: z.string().trim().min(1, "Title is required").max(240),
    kind: scheduleKindSchema.default("event"),
    domain: domainSchema,
    location_notes: z.string().max(2000).nullable().optional(),
    starts_at: z.string().datetime({ offset: true }),
    ends_at: z.string().datetime({ offset: true }),
    timezone: timezoneSchema.default("UTC"),
    allow_overlap: z.boolean().default(false),
    task_due_at: z.string().datetime({ offset: true }).nullable().optional(),
    task_priority_override: prioritySchema.nullable().optional(),
  })
  .refine((d) => new Date(d.ends_at) > new Date(d.starts_at), {
    message: "End time must be after start time",
    path: ["ends_at"],
  });

export const updateScheduleEntrySchema = z
  .object({
    title: z.string().trim().min(1).max(240).optional(),
    kind: scheduleKindSchema.optional(),
    domain: domainSchema.optional(),
    location_notes: z.string().max(2000).nullable().optional(),
    starts_at: z.string().datetime({ offset: true }).optional(),
    ends_at: z.string().datetime({ offset: true }).optional(),
    status: scheduleStatusSchema.optional(),
    timezone: timezoneSchema.optional(),
    allow_overlap: z.boolean().default(false),
    confirm_task_due_at_update: z.boolean().default(false),
    new_task_due_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine(
    (d) => {
      if (d.starts_at && d.ends_at) {
        return new Date(d.ends_at) > new Date(d.starts_at);
      }
      return true;
    },
    { message: "End time must be after start time", path: ["ends_at"] }
  );

export const updatePreferencesSchema = z.object({
  display_name: z.string().trim().max(120).optional(),
  gender: z.enum(["male", "female"]).nullable().optional(),
  timezone: timezoneSchema.optional(),
  locale: z.string().min(2).max(20).optional(),
  week_starts_on: z.number().int().min(0).max(6).optional(),
  display_mode: displayModeSchema.optional(),
  visual_profile: visualProfileSchema.optional(),
  onboarding_completed: z.boolean().optional(),
  onboarding_step: z.number().int().min(1).max(10).optional(),
  onboarding_draft: z.record(z.unknown()).optional(),
  academic_defaults: z
    .object({
      default_module_count: z.number().int().min(1).max(15),
    })
    .optional(),
  scheduling_defaults: z
    .object({
      sleep_start: z.string().regex(/^\d{2}:\d{2}$/),
      sleep_end: z.string().regex(/^\d{2}:\d{2}$/),
      break_minutes: z.number().int().min(0).max(120),
      daily_max_minutes: z.number().int().min(30).max(960),
    })
    .optional(),
  custom_categories: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: z.string().trim().min(1).max(60),
        color: z.string().min(1).max(30),
        icon: z.string().min(1).max(30),
      })
    )
    .max(30)
    .optional(),
  quiet_hours: z
    .object({
      enabled: z.boolean(),
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
    })
    .optional(),
  accessibility_settings: z
    .object({
      reduced_motion: z.boolean(),
      high_contrast: z.boolean(),
    })
    .optional(),
  notification_defaults: z
    .object({
      academic: z.boolean(),
      general: z.boolean(),
      tasks: z.boolean(),
      exams: z.boolean(),
      events: z.boolean(),
      daily_summaries: z.boolean(),
    })
    .optional(),
});

export const taskListQuerySchema = z.object({
  domain: domainSchema.optional(),
  category: z.string().optional(),
  priority: prioritySchema.optional(),
  status: taskStatusSchema.optional(),
  source: taskSourceSchema.optional(),
  include_archived: z.coerce.boolean().default(false),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(25),
});

// P2 Schemas: Routines, Academic, General, Reminders, Push, Recovery

export const createScheduleTemplateItemSchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    domain: domainSchema,
    category: z.string().trim().min(1).max(60).default("routine"),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1),
    local_start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    local_end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    timezone: timezoneSchema.default("UTC"),
    active_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    active_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  })
  .refine((d) => d.local_end_time > d.local_start_time, {
    message: "End time must be after start time",
    path: ["local_end_time"],
  });

export const confirmRoutineBatchSchema = z.object({
  activities: z.array(createScheduleTemplateItemSchema).min(1).max(20),
});

export const templateOccurrenceExceptionSchema = z.object({
  occurrence_key: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  action: z.enum(["skip", "reschedule", "replace"]),
  title: z.string().trim().min(1).max(240).optional(),
  starts_at: z.string().datetime({ offset: true }).optional(),
  ends_at: z.string().datetime({ offset: true }).optional(),
});

export const createSubjectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  term_id: z.string().uuid().nullable().optional(),
  exam_at: z.string().datetime({ offset: true }).nullable().optional(),
  difficulty: z.number().int().min(1).max(5).default(3),
  priority_override: prioritySchema.nullable().optional(),
  target_grade: z.string().max(20).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const createModuleSchema = z.object({
  subject_id: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  difficulty: z.number().int().min(1).max(5).default(3),
  estimated_minutes: z.number().int().min(10).max(10000).default(120),
});

export const createTopicSchema = z.object({
  module_id: z.string().uuid(),
  parent_topic_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  difficulty: z.number().int().min(1).max(5).default(3),
  estimated_minutes: z.number().int().min(5).max(2880).default(45),
});

export const createProjectCourseSchema = z.object({
  domain: domainSchema.default("general"),
  type: z.enum([
    "coding_dsa",
    "online_course",
    "personal_project",
    "hackathon",
    "sport_fitness",
    "hobby",
    "other",
  ]),
  title: z.string().trim().min(1).max(200),
  provider_name: z.string().max(120).nullable().optional(),
  target_at: z.string().datetime({ offset: true }).nullable().optional(),
  progress_percent: z.number().int().min(0).max(100).default(0),
  problems_solved_count: z.number().int().min(0).default(0),
  lessons_completed_count: z.number().int().min(0).default(0),
});

export const createReminderSchema = z
  .object({
    task_id: z.string().uuid().nullable().optional(),
    schedule_entry_id: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(1).max(240),
    domain: domainSchema.default("general"),
    fire_at: z.string().datetime({ offset: true }),
    channel_preferences: z
      .object({
        in_app: z.boolean().default(true),
        push: z.boolean().default(true),
      })
      .default({ in_app: true, push: true }),
  })
  .refine((d) => !(d.task_id && d.schedule_entry_id), {
    message: "Reminder may target at most one entity (task or schedule entry).",
  });

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(10),
    auth: z.string().min(6),
  }),
  device_label: z.string().trim().min(1).max(80).default("Browser"),
});

export const recoveryApplySchema = z.object({
  entry_id: z.string().uuid(),
  action: z.enum([
    "reschedule_later_today",
    "reschedule_tomorrow",
    "shorten",
    "split",
    "skip",
    "keep_pending",
  ]),
  slots: z
    .array(
      z.object({
        starts_at: z.string().datetime({ offset: true }),
        ends_at: z.string().datetime({ offset: true }),
      })
    )
    .optional(),
});
