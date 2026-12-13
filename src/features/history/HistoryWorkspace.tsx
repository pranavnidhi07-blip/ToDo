"use client";

import { useState } from "react";
import { History } from "lucide-react";
import { DomainBadge, StatusBadge } from "@/components/ui/DomainBadges";
import type { ScheduleEntryRecord, TaskRecord } from "@/types/domain";

export function HistoryWorkspace({
  tasks,
  pastEntries,
}: {
  tasks: TaskRecord[];
  pastEntries: ScheduleEntryRecord[];
}) {
  const [tab, setTab] = useState<"all" | "tasks" | "events">("all");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <History className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>History &amp; Past Events</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Completed, missed, skipped, cancelled tasks and expired events—kept distinct from active recurring templates.
        </p>
      </div>

      <div role="tablist" aria-label="History filter" className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        {(
          [
            { id: "all", label: "All History" },
            { id: "tasks", label: `Tasks (${tasks.length})` },
            { id: "events", label: `Past & Completed Sessions (${pastEntries.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold min-h-[36px] ${
              tab === t.id
                ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(tab === "all" || tab === "tasks") && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Terminal Tasks</h2>
          {tasks.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No completed, skipped, or cancelled tasks yet.</p>
          ) : (
            <ul className="space-y-2">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-medium text-sm">{task.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {task.completed_at
                        ? `Completed ${new Date(task.completed_at).toLocaleString()}`
                        : `Updated ${new Date(task.updated_at).toLocaleString()}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <DomainBadge domain={task.domain} />
                    <StatusBadge status={task.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {(tab === "all" || tab === "events") && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Past Events &amp; Historical Sessions</h2>
          {pastEntries.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No past events or historical sessions yet.</p>
          ) : (
            <ul className="space-y-2">
              {pastEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-medium text-sm">{entry.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {new Date(entry.starts_at).toLocaleString()} –{" "}
                      {new Date(entry.ends_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <DomainBadge domain={entry.domain} />
                    <span className="text-xs capitalize rounded-md bg-[var(--bg-elevated)] px-2.5 py-0.5 font-medium">
                      {entry.status === "scheduled" ? "past" : entry.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
