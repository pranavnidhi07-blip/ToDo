import { describe, expect, it } from "vitest";
import { getEffectivePriority, isTaskOverdue } from "@/types/domain";

describe("domain task helpers", () => {
  it("uses priority_override when set, otherwise falls back to priority_suggested", () => {
    expect(
      getEffectivePriority({ priority_suggested: "low", priority_override: "high" })
    ).toBe("high");
    expect(
      getEffectivePriority({ priority_suggested: "medium", priority_override: null })
    ).toBe("medium");
  });

  it("derives overdue strictly for non-terminal tasks past due_at", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    expect(
      isTaskOverdue({ due_at: "2026-12-13T11:00:00Z", status: "not_started" }, now)
    ).toBe(true);
    expect(
      isTaskOverdue({ due_at: "2026-12-13T11:00:00Z", status: "in_progress" }, now)
    ).toBe(true);
    expect(
      isTaskOverdue({ due_at: "2026-12-13T11:00:00Z", status: "completed" }, now)
    ).toBe(false);
    expect(
      isTaskOverdue({ due_at: "2026-12-13T11:00:00Z", status: "skipped" }, now)
    ).toBe(false);
    expect(
      isTaskOverdue({ due_at: "2026-12-13T11:00:00Z", status: "cancelled" }, now)
    ).toBe(false);
    expect(
      isTaskOverdue({ due_at: "2026-12-13T13:00:00Z", status: "not_started" }, now)
    ).toBe(false);
    expect(isTaskOverdue({ due_at: null, status: "not_started" }, now)).toBe(false);
  });
});
