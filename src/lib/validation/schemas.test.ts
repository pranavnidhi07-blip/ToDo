import { describe, expect, it } from "vitest";
import {
  createScheduleEntrySchema,
  createTaskSchema,
  isValidIanaTimezone,
  updatePreferencesSchema,
} from "@/lib/validation/schemas";

describe("validation schemas", () => {
  it("validates IANA timezones accurately", () => {
    expect(isValidIanaTimezone("Asia/Kolkata")).toBe(true);
    expect(isValidIanaTimezone("America/New_York")).toBe(true);
    expect(isValidIanaTimezone("Invalid/Timezone_XYZ")).toBe(false);
  });

  it("rejects schedule end before start on createTaskSchema", () => {
    const res = createTaskSchema.safeParse({
      domain: "academic",
      title: "Study OS",
      schedule: {
        starts_at: "2026-12-14T10:00:00Z",
        ends_at: "2026-12-14T09:00:00Z",
        timezone: "Asia/Kolkata",
      },
    });
    expect(res.success).toBe(false);
  });

  it("accepts valid transactional task + schedule payload", () => {
    const res = createTaskSchema.safeParse({
      domain: "academic",
      title: "Revise Graph Theory",
      estimated_minutes: 60,
      schedule: {
        starts_at: "2026-12-14T10:00:00Z",
        ends_at: "2026-12-14T11:00:00Z",
        timezone: "Asia/Kolkata",
        kind: "study",
      },
    });
    expect(res.success).toBe(true);
  });

  it("rejects invalid display_mode or visual_profile on preferences", () => {
    const res = updatePreferencesSchema.safeParse({
      display_mode: "rainbow",
      visual_profile: "custom",
    });
    expect(res.success).toBe(false);
  });

  it("validates createScheduleEntrySchema time ordering", () => {
    const res = createScheduleEntrySchema.safeParse({
      title: "Lecture",
      domain: "academic",
      starts_at: "2026-12-14T09:00:00Z",
      ends_at: "2026-12-14T10:00:00Z",
      create_task: true,
    });
    expect(res.success).toBe(true);
  });
});
