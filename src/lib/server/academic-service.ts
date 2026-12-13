import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import {
  createModuleSchema,
  createSubjectSchema,
  createTopicSchema,
} from "@/lib/validation/schemas";
import { DomainConflictError, DomainNotFoundError } from "@/lib/server/tasks-service";
import type { SubjectRecord } from "@/types/domain";

export async function listAcademicOverview(supabase: SupabaseClient, userId: string) {
  const [termsRes, subjectsRes, studyEntriesRes] = await Promise.all([
    supabase
      .from("academic_terms")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("subjects")
      .select("*, modules(*, topics(*))")
      .eq("user_id", userId)
      .order("exam_at", { ascending: true, nullsFirst: false }),
    supabase
      .from("schedule_entries")
      .select("starts_at, ends_at, status, kind")
      .eq("user_id", userId)
      .eq("domain", "academic")
      .eq("status", "completed"),
  ]);

  if (termsRes.error) throw termsRes.error;
  if (subjectsRes.error) throw subjectsRes.error;
  if (studyEntriesRes.error) throw studyEntriesRes.error;

  const subjects = (subjectsRes.data ?? []) as SubjectRecord[];
  for (const subj of subjects) {
    subj.modules?.sort((a, b) => a.sort_order - b.sort_order);
  }

  const completedStudyMinutes = (studyEntriesRes.data ?? []).reduce((sum, e) => {
    const mins = Math.round(
      (new Date(e.ends_at as string).getTime() - new Date(e.starts_at as string).getTime()) /
        60000
    );
    return sum + Math.max(0, mins);
  }, 0);

  return {
    terms: termsRes.data ?? [],
    subjects,
    completed_study_minutes: completedStudyMinutes,
  };
}

export async function createSubject(
  supabase: SupabaseClient,
  input: z.infer<typeof createSubjectSchema>
) {
  const { data, error } = await supabase.rpc("create_subject_with_modules", {
    p_name: input.name,
    p_term_id: input.term_id ?? null,
    p_exam_at: input.exam_at ?? null,
    p_difficulty: input.difficulty,
    p_priority_override: input.priority_override ?? null,
    p_target_grade: input.target_grade ?? null,
    p_notes: input.notes ?? null,
  });

  if (error) throw error;
  return data;
}

export async function createModule(
  supabase: SupabaseClient,
  userId: string,
  input: z.infer<typeof createModuleSchema>
) {
  const { data: existing } = await supabase
    .from("modules")
    .select("sort_order")
    .eq("user_id", userId)
    .eq("subject_id", input.subject_id)
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextOrder = ((existing?.[0]?.sort_order as number | undefined) ?? 0) + 1;

  const { data, error } = await supabase
    .from("modules")
    .insert({
      user_id: userId,
      subject_id: input.subject_id,
      title: input.title,
      sort_order: nextOrder,
      difficulty: input.difficulty,
      estimated_minutes: input.estimated_minutes,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteModuleSafe(
  supabase: SupabaseClient,
  userId: string,
  moduleId: string,
  confirm: boolean
) {
  const { data: topics } = await supabase
    .from("topics")
    .select("id, status")
    .eq("user_id", userId)
    .eq("module_id", moduleId);

  const hasProgress = (topics ?? []).some((t) => t.status !== "not_started");
  if (hasProgress && !confirm) {
    throw new DomainConflictError(
      "This module contains topic progress. Confirm deletion before removing it.",
      [moduleId]
    );
  }

  const { data, error } = await supabase
    .from("modules")
    .delete()
    .eq("id", moduleId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new DomainNotFoundError("Module not found.");
  return data;
}

export async function createTopic(
  supabase: SupabaseClient,
  userId: string,
  input: z.infer<typeof createTopicSchema>
) {
  const { data, error } = await supabase
    .from("topics")
    .insert({
      user_id: userId,
      module_id: input.module_id,
      parent_topic_id: input.parent_topic_id ?? null,
      title: input.title,
      difficulty: input.difficulty,
      estimated_minutes: input.estimated_minutes,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}
