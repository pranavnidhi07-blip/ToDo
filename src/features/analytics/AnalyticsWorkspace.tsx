"use client";

import { useRouter } from "next/navigation";
import { BarChart3, Compass, GraduationCap } from "lucide-react";
import type { SeparateAnalyticsReport } from "@/lib/server/analytics-service";

export function AnalyticsWorkspace({
  report,
}: {
  report: SeparateAnalyticsReport;
}) {
  const router = useRouter();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Analytics</span>
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Academic and General metrics are calculated separately—cancelled tasks are excluded from denominators.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {[
            { days: 1, label: "Daily" },
            { days: 7, label: "Weekly" },
            { days: 30, label: "Monthly" },
          ].map((opt) => (
            <button
              key={opt.days}
              type="button"
              onClick={() => router.push(`/analytics?days=${opt.days}`)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold min-h-[36px] ${
                report.range_days === opt.days
                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Academic Analytics */}
        <section className="rounded-2xl border border-[var(--academic-border)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2 text-[var(--academic-fg)]">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
            <span>Academic Progress ({report.range_days}d)</span>
          </h2>

          <div className="space-y-1">
            <div className="flex justify-between text-sm font-semibold">
              <span>Task Completion</span>
              <span>
                {report.academic.completion_percent !== null
                  ? `${report.academic.completion_percent}%`
                  : "N/A"}{" "}
                ({report.academic.completion_numerator}/{report.academic.completion_denominator})
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {report.academic.completion_definition}
            </p>
          </div>

          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">Academic analytics metrics</caption>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Completed study time</td>
                <td className="py-2 text-right font-semibold">
                  {Math.round((report.academic.completed_minutes / 60) * 10) / 10}h
                </td>
              </tr>
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Syllabus topics completed</td>
                <td className="py-2 text-right font-semibold">
                  {report.academic.topics_completed} / {report.academic.topics_total} (
                  {report.academic.exam_readiness_percent ?? 0}%)
                </td>
              </tr>
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Skipped / Missed / Cancelled</td>
                <td className="py-2 text-right font-semibold">
                  {report.academic.skipped_tasks} / {report.academic.missed_sessions} /{" "}
                  {report.academic.cancelled_tasks}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* General Analytics */}
        <section className="rounded-2xl border border-[var(--general-border)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2 text-[var(--general-fg)]">
            <Compass className="h-5 w-5" aria-hidden="true" />
            <span>General Progress ({report.range_days}d)</span>
          </h2>

          <div className="space-y-1">
            <div className="flex justify-between text-sm font-semibold">
              <span>Task Completion</span>
              <span>
                {report.general.completion_percent !== null
                  ? `${report.general.completion_percent}%`
                  : "N/A"}{" "}
                ({report.general.completion_numerator}/{report.general.completion_denominator})
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {report.general.completion_definition}
            </p>
          </div>

          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">General analytics metrics</caption>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Completed activity time</td>
                <td className="py-2 text-right font-semibold">
                  {Math.round((report.general.completed_minutes / 60) * 10) / 10}h
                </td>
              </tr>
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Problems solved &amp; lessons</td>
                <td className="py-2 text-right font-semibold">
                  {report.general.problems_solved_total} problems ·{" "}
                  {report.general.lessons_completed_total} lessons
                </td>
              </tr>
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Routine consistency (completed)</td>
                <td className="py-2 text-right font-semibold">
                  {report.general.routine_completed_sessions} sessions
                </td>
              </tr>
              <tr>
                <td className="py-2 text-[var(--text-muted)]">Skipped / Missed / Cancelled</td>
                <td className="py-2 text-right font-semibold">
                  {report.general.skipped_tasks} / {report.general.missed_sessions} /{" "}
                  {report.general.cancelled_tasks}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
