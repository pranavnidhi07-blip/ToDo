import { DateTime } from "luxon";
import { findFreeIntervals, type TimeInterval } from "@/lib/scheduling/availability";
import type { Priority, ScheduleEntryRecord } from "@/types/domain";

export interface ExamTopicCandidate {
  id: string;
  subject_id: string;
  module_id: string;
  title: string;
  estimated_minutes: number;
  difficulty: number;
  status: "not_started" | "in_progress" | "completed";
  revision_status: "none" | "needs_revision" | "revised";
}

export interface ExamPlanRequestSubject {
  subject_id: string;
  subject_name: string;
  exam_at: string; // ISO timestamptz
  difficulty: number;
  priority_override: Priority | null;
  revision_buffer_days: number; // default 1
  no_study_on_exam_day: boolean; // default true
  allow_exam_day_review: boolean; // default false
  topics: ExamTopicCandidate[];
}

export interface ExamPlannedSession {
  subject_id: string;
  topic_id?: string;
  title: string;
  kind: "study" | "practice" | "revision" | "mock_test";
  starts_at: string;
  ends_at: string;
  timezone: string;
  notes: string;
}

export interface ExamPlanDiff {
  kept_completed_count: number;
  removed_future_count: number;
  added_draft_count: number;
}

export interface ExamPlanDraftResult {
  sessions: ExamPlannedSession[];
  unscheduled_topics: Array<{
    subject_id: string;
    topic_id: string;
    title: string;
    remaining_minutes: number;
    reason: string;
  }>;
  estimated_gap_minutes: number;
  diff: ExamPlanDiff;
}

function getExamWindowRule(
  localDateStr: string,
  examLocalDateStr: string,
  bufferDays: number
): "exam_day" | "revision_buffer" | "learning_window" | "after_exam" {
  const d = DateTime.fromISO(localDateStr);
  const exam = DateTime.fromISO(examLocalDateStr);
  const diffDays = Math.round(exam.diff(d, "days").days);
  if (diffDays < 0) return "after_exam";
  if (diffDays === 0) return "exam_day";
  if (diffDays <= bufferDays) return "revision_buffer";
  return "learning_window";
}

/**
 * Generates a draft multi-exam preparation plan respecting revision-only buffers,
 * exam-day protection, fixed commitments, and daily study limits (SDD 7.4, AC-07).
 */
export function generateExamPlanDraft(params: {
  subjects: ExamPlanRequestSubject[];
  fixedEntries: Array<Pick<ScheduleEntryRecord, "id" | "starts_at" | "ends_at" | "status" | "source">>;
  timezone: string;
  dailyStudyLimitMinutes?: number;
  preferredSessionMinutes?: number;
  breakMinutes?: number;
  now?: Date;
}): ExamPlanDraftResult {
  const tz = params.timezone || "UTC";
  const now = params.now ?? new Date();
  const dailyCap = params.dailyStudyLimitMinutes ?? 240;
  const sessionLen = params.preferredSessionMinutes ?? 50;
  const breakMins = params.breakMinutes ?? 10;

  // Sort subjects by proximity & difficulty
  const sortedSubjects = [...params.subjects].sort((a, b) => {
    const diffMs = new Date(a.exam_at).getTime() - new Date(b.exam_at).getTime();
    if (diffMs !== 0) return diffMs;
    return b.difficulty - a.difficulty;
  });

  const maxExamMs = Math.max(
    now.getTime(),
    ...sortedSubjects.map((s) => new Date(s.exam_at).getTime())
  );

  const fixedIntervals: TimeInterval[] = params.fixedEntries
    .filter((e) => e.status === "scheduled" || e.status === "in_progress")
    // Exclude future uncompleted exam_plan slots that would be replaced on regeneration
    .filter((e) => !(e.source === "exam_plan" && e.status === "scheduled" && new Date(e.starts_at) > now))
    .map((e) => ({
      startsAtMs: new Date(e.starts_at).getTime(),
      endsAtMs: new Date(e.ends_at).getTime(),
    }));

  const keptCompletedCount = params.fixedEntries.filter(
    (e) => e.source === "exam_plan" && e.status === "completed"
  ).length;
  const removedFutureCount = params.fixedEntries.filter(
    (e) => e.source === "exam_plan" && e.status === "scheduled" && new Date(e.starts_at) > now
  ).length;

  const startLocalDay = DateTime.fromJSDate(now, { zone: tz }).startOf("day");
  const endLocalDay = DateTime.fromMillis(maxExamMs, { zone: tz }).startOf("day");
  const totalDays = Math.max(0, Math.min(90, Math.round(endLocalDay.diff(startLocalDay, "days").days)));

  // Build daily available slots (07:00 - 22:00 local) subtracting fixed intervals
  const daySlots = new Map<string, TimeInterval[]>();
  const dayUsedMinutes = new Map<string, number>();

  for (let i = 0; i <= totalDays; i++) {
    const day = startLocalDay.plus({ days: i });
    const dayKey = day.toISODate()!;
    const dayWindowStart = day.set({ hour: 7, minute: 0, second: 0 }).toJSDate();
    const effectiveStart = dayWindowStart > now ? dayWindowStart : new Date(Math.ceil(now.getTime() / 60000) * 60000);
    const dayWindowEnd = day.set({ hour: 22, minute: 0, second: 0 }).toJSDate();
    const free = effectiveStart < dayWindowEnd
      ? findFreeIntervals(effectiveStart, dayWindowEnd, fixedIntervals, 20)
      : [];
    daySlots.set(dayKey, free);
    dayUsedMinutes.set(dayKey, 0);
  }

  const sessions: ExamPlannedSession[] = [];
  const unscheduledTopics: ExamPlanDraftResult["unscheduled_topics"] = [];

  function allocateOnDays(
    candidateDays: string[],
    subject: ExamPlanRequestSubject,
    title: string,
    kind: ExamPlannedSession["kind"],
    neededMinutes: number,
    topicId?: string
  ): number {
    let remaining = neededMinutes;
    for (const dayKey of candidateDays) {
      if (remaining <= 0) break;
      const used = dayUsedMinutes.get(dayKey) ?? 0;
      const capLeft = dailyCap - used;
      if (capLeft < 20) continue;

      const intervals = daySlots.get(dayKey) ?? [];
      for (let idx = 0; idx < intervals.length && remaining > 0; idx++) {
        const iv = intervals[idx]!;
        const availMins = Math.floor((iv.endsAtMs - iv.startsAtMs) / 60000);
        if (availMins < 20) continue;

        const blockMins = Math.min(remaining, sessionLen, availMins, dailyCap - (dayUsedMinutes.get(dayKey) ?? 0));
        if (blockMins < 20) continue;

        const sMs = iv.startsAtMs;
        const eMs = sMs + blockMins * 60000;

        sessions.push({
          subject_id: subject.subject_id,
          topic_id: topicId,
          title,
          kind,
          starts_at: new Date(sMs).toISOString(),
          ends_at: new Date(eMs).toISOString(),
          timezone: tz,
          notes: `${kind} session for ${subject.subject_name}`,
        });

        // Advance interval start past break buffer
        iv.startsAtMs = eMs + breakMins * 60000;
        dayUsedMinutes.set(dayKey, (dayUsedMinutes.get(dayKey) ?? 0) + blockMins);
        remaining -= blockMins;
      }
    }
    return remaining;
  }

  const allDays = Array.from(daySlots.keys());

  for (const subject of sortedSubjects) {
    const examLocalDate = DateTime.fromISO(subject.exam_at, { zone: tz }).toISODate()!;
    const bufferDays = Math.max(0, subject.revision_buffer_days);

    const learningDays = allDays.filter(
      (d) => getExamWindowRule(d, examLocalDate, bufferDays) === "learning_window"
    );
    const bufferDaysList = allDays.filter(
      (d) => getExamWindowRule(d, examLocalDate, bufferDays) === "revision_buffer"
    );

    const incompleteTopics = subject.topics.filter((t) => t.status !== "completed");
    const completedTopics = subject.topics.filter((t) => t.status === "completed");

    // 1. Schedule new-topic learning strictly BEFORE revision-only buffer begins (AC-07)
    for (const topic of incompleteTopics) {
      const rem = allocateOnDays(
        learningDays,
        subject,
        `${subject.subject_name}: Learn ${topic.title}`,
        "study",
        topic.estimated_minutes,
        topic.id
      );

      if (rem > 0) {
        unscheduledTopics.push({
          subject_id: subject.subject_id,
          topic_id: topic.id,
          title: topic.title,
          remaining_minutes: rem,
          reason:
            learningDays.length === 0
              ? "No learning days remain before the revision-only buffer."
              : "Insufficient free time within daily study limits before the revision buffer.",
        });
      }
    }

    // 2. Schedule practice/mock test before revision-only buffer if time remains
    if (learningDays.length > 0 && incompleteTopics.length > 0) {
      allocateOnDays(
        learningDays.slice(-2),
        subject,
        `${subject.subject_name}: Practice & Mock Recall`,
        "practice",
        Math.min(sessionLen, 60)
      );
    }

    // 3. Schedule revision-only sessions inside the revision buffer (never unlearned new-topic learning)
    if (bufferDaysList.length > 0) {
      const revisionTitle =
        completedTopics.length > 0
          ? `${subject.subject_name}: Revision (${completedTopics.length} covered topics & summaries)`
          : `${subject.subject_name}: Core Summary & Flashcard Revision`;

      allocateOnDays(bufferDaysList, subject, revisionTitle, "revision", sessionLen);
    }

    // 4. Exam day: no regular study by default; optional quick review only when explicitly opted in (AC-07)
    if (!subject.no_study_on_exam_day || subject.allow_exam_day_review) {
      if (allDays.includes(examLocalDate)) {
        const examInstantMs = new Date(subject.exam_at).getTime();
        const examDaySlots = (daySlots.get(examLocalDate) ?? []).filter(
          (iv) => iv.startsAtMs + 25 * 60000 <= examInstantMs
        );
        if (examDaySlots.length > 0) {
          const iv = examDaySlots[0]!;
          const reviewMins = Math.min(30, Math.floor((iv.endsAtMs - iv.startsAtMs) / 60000));
          if (reviewMins >= 20) {
            sessions.push({
              subject_id: subject.subject_id,
              title: `${subject.subject_name}: Quick Pre-Exam Review`,
              kind: "revision",
              starts_at: new Date(iv.startsAtMs).toISOString(),
              ends_at: new Date(iv.startsAtMs + reviewMins * 60000).toISOString(),
              timezone: tz,
              notes: "Optional exam-day quick review",
            });
            iv.startsAtMs += (reviewMins + breakMins) * 60000;
          }
        }
      }
    }
  }

  sessions.sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  const estimatedGapMinutes = unscheduledTopics.reduce(
    (sum, item) => sum + item.remaining_minutes,
    0
  );

  return {
    sessions,
    unscheduled_topics: unscheduledTopics,
    estimated_gap_minutes: estimatedGapMinutes,
    diff: {
      kept_completed_count: keptCompletedCount,
      removed_future_count: removedFutureCount,
      added_draft_count: sessions.length,
    },
  };
}
