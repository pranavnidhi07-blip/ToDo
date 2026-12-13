import { describe, expect, it } from "vitest";
import { computeSeparateAnalytics } from "@/lib/server/analytics-service";
import type { TaskRecord } from "@/types/domain";

function makeTask(partial: Partial<TaskRecord>): TaskRecord {
  return {
    id: partial.id ?? "t",
    user_id: "u",
    domain: partial.domain ?? "academic",
    title: partial.title ?? "Task",
    description: null,
    category: "general",
    priority_suggested: "medium",
    priority_override: null,
    priority_reason: null,
    status: partial.status ?? "not_started",
    due_at: null,
    estimated_minutes: 30,
    completed_at: null,
    archived_at: null,
    source: "manual",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  };
}

describe("analytics separation & denominator rules (SDD 14.1)", () => {
  it("excludes cancelled tasks from completion denominators and keeps skipped separate", () => {
    const report = computeSeparateAnalytics({
      rangeDays: 30,
      tasks: [
        makeTask({ id: "1", domain: "academic", status: "completed" }),
        makeTask({ id: "2", domain: "academic", status: "skipped" }),
        makeTask({ id: "3", domain: "academic", status: "cancelled" }), // excluded!
        makeTask({ id: "4", domain: "general", status: "completed" }),
        makeTask({ id: "5", domain: "general", status: "not_started" }),
      ],
      entries: [],
      subjects: [],
      projects: [],
    });

    // Academic: 1 completed / (1 completed + 0 open + 1 skipped) = 50%
    expect(report.academic.completion_numerator).toBe(1);
    expect(report.academic.completion_denominator).toBe(2);
    expect(report.academic.completion_percent).toBe(50);
    expect(report.academic.cancelled_tasks).toBe(1);
    expect(report.academic.skipped_tasks).toBe(1);

    // General: 1 completed / 2 = 50% (separate object)
    expect(report.general.completion_numerator).toBe(1);
    expect(report.general.completion_denominator).toBe(2);
    expect(report.general.completion_percent).toBe(50);
  });
});
