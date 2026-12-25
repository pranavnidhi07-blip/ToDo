import { requirePageUser } from "@/lib/auth/session";
import { TodayBoard } from "@/components/premium/TodayBoard";

export default async function TimetablePage() {
  await requirePageUser("/timetable");
  return <TodayBoard name="" weekOnly />;
}
