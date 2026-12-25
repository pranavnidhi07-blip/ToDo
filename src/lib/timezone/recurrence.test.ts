import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { expandTemplateOccurrences } from "@/lib/timezone/recurrence";

describe("recurrence expansion (DST & exceptions)", () => {
  it("preserves local wall-clock time across America/New_York DST spring-forward", () => {
    // US DST 2026 starts Sunday, 8 March 2026 at 02:00 local (EST UTC-5 -> EDT UTC-4)
    const occs = expandTemplateOccurrences(
      {
        id: "tpl-1",
        title: "Morning Study",
        domain: "academic",
        category: "study",
        recurrence_rule: "FREQ=DAILY",
        weekdays: [],
        local_start_time: "09:00:00",
        local_end_time: "10:00:00",
        timezone: "America/New_York",
        active_from: "2026-03-07",
        active_until: "2026-03-09",
        is_active: true,
      },
      new Date("2026-03-07T00:00:00Z"),
      new Date("2026-03-10T05:00:00Z")
    );

    expect(occs).toHaveLength(3);
    for (const o of occs) {
      const local = DateTime.fromISO(o.starts_at).setZone("America/New_York");
      expect(local.hour).toBe(9);
      expect(local.minute).toBe(0);
    }
    // 7 Mar is 14:00Z (EST), 8 & 9 Mar are 13:00Z (EDT)
    expect(occs[0]?.starts_at).toBe("2026-03-07T14:00:00.000Z");
    expect(occs[1]?.starts_at).toBe("2026-03-08T13:00:00.000Z");
  });

  it("skips already-materialized occurrence_keys (AC-04 single-occurrence isolation)", () => {
    const existing = new Set(["2026-12-16"]);
    const occs = expandTemplateOccurrences(
      {
        id: "tpl-2",
        title: "Weekly Badminton",
        domain: "general",
        category: "sport",
        recurrence_rule: "FREQ=WEEKLY;BYDAY=MO,WE,FR",
        weekdays: [1, 3, 5],
        local_start_time: "18:00:00",
        local_end_time: "19:00:00",
        timezone: "Asia/Kolkata",
        active_from: "2026-12-14",
        active_until: "2026-12-20",
        is_active: true,
      },
      new Date("2026-12-14T00:00:00Z"),
      new Date("2026-12-20T23:59:59Z"),
      existing
    );

    const keys = occs.map((o) => o.occurrence_key);
    expect(keys).toEqual(["2026-12-14", "2026-12-18"]);
  });

  it("returns empty array when template is paused or inactive", () => {
    const occs = expandTemplateOccurrences(
      {
        id: "tpl-3",
        title: "Paused Routine",
        domain: "general",
        category: "routine",
        recurrence_rule: "FREQ=DAILY",
        weekdays: [],
        local_start_time: "08:00:00",
        local_end_time: "08:30:00",
        timezone: "UTC",
        active_from: "2026-12-01",
        active_until: null,
        is_active: true,
        is_paused: true,
      },
      new Date("2026-12-14T00:00:00Z"),
      new Date("2026-12-16T23:59:59Z")
    );
    expect(occs).toEqual([]);
  });
});
