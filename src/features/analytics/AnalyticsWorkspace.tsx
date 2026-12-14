"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Compass, GraduationCap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SeparateAnalyticsReport } from "@/lib/server/analytics-service";
import type { TaskRecord } from "@/types/domain";

export function AnalyticsWorkspace({
  report,
  recentTasks = [],
}: {
  report: SeparateAnalyticsReport;
  recentTasks?: TaskRecord[];
}) {
  const router = useRouter();
  const [selectedDomain, setSelectedDomain] = useState<"academic" | "general" | null>(null);

  const chartData = [
    {
      name: "Academic",
      domainKey: "academic" as const,
      Completed: report.academic.completed_tasks,
      Open: report.academic.open_tasks,
      Skipped: report.academic.skipped_tasks,
    },
    {
      name: "General",
      domainKey: "general" as const,
      Completed: report.general.completed_tasks,
      Open: report.general.open_tasks,
      Skipped: report.general.skipped_tasks,
    },
  ];

  const drilldownTasks = selectedDomain
    ? recentTasks.filter((t) => t.domain === selectedDomain).slice(0, 10)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Analytics</span>
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Academic and General metrics are kept separate—select a chart bar to inspect matching records.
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

      {/* Interactive Recharts Chart (Sec 14 & 20) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Task Breakdown by Area (Click a bar to drill down)</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSelectedDomain("academic")}
              className="rounded-lg border border-[var(--academic-border)] bg-[var(--academic-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--academic-fg)]"
            >
              Inspect Academic
            </button>
            <button
              type="button"
              onClick={() => setSelectedDomain("general")}
              className="rounded-lg border border-[var(--general-border)] bg-[var(--general-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--general-fg)]"
            >
              Inspect General
            </button>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              onClick={(state) => {
                const label = state?.activeLabel;
                if (label === "Academic") setSelectedDomain("academic");
                if (label === "General") setSelectedDomain("general");
              }}
            >
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="Completed" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Open" fill="#6366f1" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Skipped" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {selectedDomain && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider">
                Recent {selectedDomain} records ({drilldownTasks.length})
              </p>
              <button
                type="button"
                onClick={() => setSelectedDomain(null)}
                className="text-xs text-[var(--text-muted)] hover:underline"
              >
                Close
              </button>
            </div>
            {drilldownTasks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No tasks in this range yet.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {drilldownTasks.map((t) => (
                  <li key={t.id} className="flex justify-between gap-2">
                    <span className="truncate font-medium">{t.title}</span>
                    <span className="capitalize text-[var(--text-muted)]">{t.status.replace("_", " ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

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
