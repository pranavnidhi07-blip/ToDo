import { requirePageUser } from "@/lib/auth/session";
import { listAcademicOverview } from "@/lib/server/academic-service";
import { AcademicWorkspace } from "@/features/academic/AcademicWorkspace";

export default async function AcademicPage() {
  const { supabase, user } = await requirePageUser("/academic");
  const overview = await listAcademicOverview(supabase, user.id);

  return (
    <AcademicWorkspace
      initialSubjects={overview.subjects}
      completedStudyMinutes={overview.completed_study_minutes}
    />
  );
}
