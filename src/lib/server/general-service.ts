import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { createProjectCourseSchema } from "@/lib/validation/schemas";
import type { ProjectCourseRecord } from "@/types/domain";

export async function listProjectsCourses(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("projects_courses")
    .select("*, milestones(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  const items = (data ?? []) as ProjectCourseRecord[];
  for (const item of items) {
    item.milestones?.sort((a, b) => a.sort_order - b.sort_order);
  }
  return items;
}

export async function createProjectCourse(
  supabase: SupabaseClient,
  userId: string,
  input: z.infer<typeof createProjectCourseSchema>
) {
  const { data, error } = await supabase
    .from("projects_courses")
    .insert({
      user_id: userId,
      domain: input.domain,
      type: input.type,
      title: input.title,
      provider_name: input.provider_name ?? null,
      target_at: input.target_at ?? null,
      progress_percent: input.progress_percent,
      problems_solved_count: input.problems_solved_count,
      lessons_completed_count: input.lessons_completed_count,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data as ProjectCourseRecord;
}
