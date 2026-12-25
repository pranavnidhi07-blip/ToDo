import { requirePageUser } from "@/lib/auth/session";
import { listAcademicOverview } from "@/lib/server/academic-service";
import { ExamPlannerWorkspace } from "@/features/exams/ExamPlannerWorkspace";

export default async function ExamsPage() {
  const { supabase, user } = await requirePageUser("/exams");
  const overview = await listAcademicOverview(supabase, user.id);

  return <ExamPlannerWorkspace subjects={overview.subjects} />;
}
