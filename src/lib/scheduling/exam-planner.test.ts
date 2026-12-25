import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { generateExamPlanDraft } from "@/lib/scheduling/exam-planner";

describe("smart exam plan generator (AC-07 & SDD 7.4)", () => {
  it("enforces 1-day revision-only buffer and zero regular exam-day sessions by default", () => {
    // Exam on 20 Jan 2027 at 14:00 UTC; planning starts 17 Jan 2027 08:00 UTC
    const now = new Date("2027-01-17T08:00:00Z");
    const plan = generateExamPlanDraft({
      timezone: "UTC",
      dailyStudyLimitMinutes: 180,
      preferredSessionMinutes: 50,
      now,
      fixedEntries: [
        {
          id: "fix-1",
          starts_at: "2027-01-18T09:00:00Z",
          ends_at: "2027-01-18T11:00:00Z",
          status: "scheduled",
          source: "manual",
        },
      ],
      subjects: [
        {
          subject_id: "subj-os",
          subject_name: "Operating Systems",
          exam_at: "2027-01-20T14:00:00Z",
          difficulty: 4,
          priority_override: "high",
          revision_buffer_days: 1,
          no_study_on_exam_day: true,
          allow_exam_day_review: false,
          topics: [
            {
              id: "t-1",
              subject_id: "subj-os",
              module_id: "m-1",
              title: "Deadlocks",
              estimated_minutes: 50,
              difficulty: 4,
              status: "not_started",
              revision_status: "none",
            },
            {
              id: "t-0",
              subject_id: "subj-os",
              module_id: "m-1",
              title: "Processes",
              estimated_minutes: 40,
              difficulty: 3,
              status: "completed",
              revision_status: "needs_revision",
            },
          ],
        },
      ],
    });

    const jan19Sessions = plan.sessions.filter(
      (s) => DateTime.fromISO(s.starts_at, { zone: "UTC" }).toISODate() === "2027-01-19"
    );
    const jan20Sessions = plan.sessions.filter(
      (s) => DateTime.fromISO(s.starts_at, { zone: "UTC" }).toISODate() === "2027-01-20"
    );

    // 19 Jan must be revision-only (no 'study' or 'practice')
    expect(jan19Sessions.length).toBeGreaterThan(0);
    expect(jan19Sessions.every((s) => s.kind === "revision")).toBe(true);

    // 20 Jan (exam date) must have zero sessions by default
    expect(jan20Sessions).toHaveLength(0);

    // Must never overlap fixed lecture on 18 Jan 09:00-11:00
    for (const s of plan.sessions) {
      const start = new Date(s.starts_at).getTime();
      const end = new Date(s.ends_at).getTime();
      const fixStart = new Date("2027-01-18T09:00:00Z").getTime();
      const fixEnd = new Date("2027-01-18T11:00:00Z").getTime();
      expect(start < fixEnd && end > fixStart).toBe(false);
    }
  });

  it("reports unscheduled syllabus gap honestly when time is insufficient", () => {
    const now = new Date("2027-01-19T08:00:00Z"); // already in 1-day revision buffer!
    const plan = generateExamPlanDraft({
      timezone: "UTC",
      now,
      fixedEntries: [],
      subjects: [
        {
          subject_id: "subj-db",
          subject_name: "DBMS",
          exam_at: "2027-01-20T14:00:00Z",
          difficulty: 5,
          priority_override: null,
          revision_buffer_days: 1,
          no_study_on_exam_day: true,
          allow_exam_day_review: false,
          topics: [
            {
              id: "t-big",
              subject_id: "subj-db",
              module_id: "m-1",
              title: "Query Optimization",
              estimated_minutes: 120,
              difficulty: 5,
              status: "not_started",
              revision_status: "none",
            },
          ],
        },
      ],
    });

    expect(plan.unscheduled_topics).toHaveLength(1);
    expect(plan.estimated_gap_minutes).toBe(120);
  });
});
