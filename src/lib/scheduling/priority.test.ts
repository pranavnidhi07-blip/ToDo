import { describe, expect, it } from "vitest";
import { computeSuggestedPriority } from "@/lib/scheduling/priority";

describe("priority scoring engine", () => {
  const now = new Date("2026-12-14T10:00:00Z");

  it("scores urgent, heavy, critical tasks in the High band (70-100) with plain-language reason", () => {
    const result = computeSuggestedPriority({
      dueAt: "2026-12-14T20:00:00Z", // < 24h
      estimatedMinutes: 180,
      remainingChecklistCount: 4,
      difficulty: 5,
      userImportance: "critical",
      status: "in_progress",
      priorityOverride: null,
      now,
    });

    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.suggestedPriority).toBe("high");
    expect(result.effectivePriority).toBe("high");
    expect(result.reason).toContain("due within 24 hours");
  });

  it("lets manual priority override take precedence over computed suggestion", () => {
    const result = computeSuggestedPriority({
      dueAt: "2026-12-13T09:00:00Z", // past due
      estimatedMinutes: 180,
      difficulty: 5,
      userImportance: "critical",
      status: "not_started",
      priorityOverride: "low",
      now,
    });

    expect(result.suggestedPriority).toBe("high");
    expect(result.effectivePriority).toBe("low");
    expect(result.reason).toContain("Manual low override");
  });
});
