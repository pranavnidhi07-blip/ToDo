import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { generateExamPlanDraft } from "@/lib/scheduling/exam-planner";
import {
  jsonError,
  jsonOk,
  unexpectedErrorResponse,
  validationErrorResponse,
} from "@/lib/server/api-response";
import type { ScheduleEntryRecord, SubjectRecord } from "@/types/domain";

const generatePlanSchema = z.object({
  revision_buffer_days: z.number().int().min(0).max(30).default(1),
  no_study_on_exam_day: z.boolean().default(true),
  allow_exam_day_review: z.boolean().default(false),
  daily_study_limit_minutes: z.number().int().min(30).max(720).default(240),
  preferred_session_minutes: z.number().int().min(20).max(180).default(50),
  include_other_exam_subjects: z.boolean().default(false),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id: subjectId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = generatePlanSchema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const [subjectsRes, entriesRes, profileRes] = await Promise.all([
      supabase
        .from("subjects")
        .select("*, modules(*, topics(*))")
        .eq("user_id", user.id),
      supabase
        .from("schedule_entries")
        .select("id, starts_at, ends_at, status, source")
        .eq("user_id", user.id)
        .in("status", ["scheduled", "in_progress", "completed"]),
      supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
    ]);

    if (subjectsRes.error) throw subjectsRes.error;
    if (entriesRes.error) throw entriesRes.error;

    const allSubjects = (subjectsRes.data ?? []) as SubjectRecord[];
    const targetSubject = allSubjects.find((s) => s.id === subjectId);
    if (!targetSubject) {
      return jsonError(404, "NOT_FOUND", "Subject not found.");
    }
    if (!targetSubject.exam_at) {
      return jsonError(400, "MISSING_EXAM_DATE", "Set an exam date on the subject before generating a plan.");
    }

    const candidateSubjects = parsed.data.include_other_exam_subjects
      ? allSubjects.filter((s) => Boolean(s.exam_at))
      : [targetSubject];

    const timezone = (profileRes.data?.timezone as string | undefined) ?? "UTC";

    const draft = generateExamPlanDraft({
      timezone,
      dailyStudyLimitMinutes: parsed.data.daily_study_limit_minutes,
      preferredSessionMinutes: parsed.data.preferred_session_minutes,
      fixedEntries: (entriesRes.data ?? []) as Array<
        Pick<ScheduleEntryRecord, "id" | "starts_at" | "ends_at" | "status" | "source">
      >,
      subjects: candidateSubjects.map((s) => ({
        subject_id: s.id,
        subject_name: s.name,
        exam_at: s.exam_at!,
        difficulty: s.difficulty,
        priority_override: s.priority_override,
        revision_buffer_days: parsed.data.revision_buffer_days,
        no_study_on_exam_day: parsed.data.no_study_on_exam_day,
        allow_exam_day_review: parsed.data.allow_exam_day_review,
        topics: (s.modules ?? []).flatMap((m) =>
          (m.topics ?? []).map((t) => ({
            id: t.id,
            subject_id: s.id,
            module_id: m.id,
            title: t.title,
            estimated_minutes: t.estimated_minutes,
            difficulty: t.difficulty,
            status: t.status,
            revision_status: t.revision_status,
          }))
        ),
      })),
    });

    // Save draft metadata in study_plans without inserting any schedule_entries until approval (SDD 7.4)
    const { data: planRow, error: planErr } = await supabase
      .from("study_plans")
      .insert({
        user_id: user.id,
        subject_id: targetSubject.id,
        revision_buffer_days: parsed.data.revision_buffer_days,
        no_study_on_exam_day: parsed.data.no_study_on_exam_day,
        allow_exam_day_review: parsed.data.allow_exam_day_review,
        daily_study_limit_minutes: parsed.data.daily_study_limit_minutes,
        draft_payload: draft,
        status: "draft",
      })
      .select("*")
      .single();

    if (planErr) throw planErr;

    return jsonOk({ plan: planRow, draft });
  } catch (err) {
    return unexpectedErrorResponse("POST /api/exams/:id/generate-plan", err);
  }
}
