"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import type { RecoveryProposal } from "@/lib/scheduling/recovery";
import type { ScheduleEntryRecord } from "@/types/domain";

export interface MissedSessionItem {
  entry: ScheduleEntryRecord;
  proposals: RecoveryProposal[];
}

export function MissedRecoveryPanel({
  items,
}: {
  items: MissedSessionItem[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localItems, setLocalItems] = useState<MissedSessionItem[]>(items);

  if (localItems.length === 0) return null;

  async function handleApply(
    entryId: string,
    proposal: RecoveryProposal
  ) {
    setBusyId(entryId);
    try {
      const res = await fetch("/api/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_id: entryId,
          action: proposal.action,
          slots: proposal.suggestedSlots?.map((s) => ({
            starts_at: s.starts_at,
            ends_at: s.ends_at,
          })),
        }),
      });
      if (res.ok && proposal.action !== "keep_pending") {
        setLocalItems((prev) => prev.filter((item) => item.entry.id !== entryId));
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      aria-label="Missed-session recovery"
      className="rounded-2xl border border-[var(--warning-fg)]/30 bg-[var(--warning-bg)]/40 p-5 space-y-4"
    >
      <div className="flex items-center gap-2 text-[var(--warning-fg)]">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        <h2 className="text-base font-semibold">
          Missed Sessions — Choose How to Recover ({localItems.length})
        </h2>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Missed sessions stay visible until you approve an action. Nothing is auto-rescheduled without your confirmation.
      </p>

      <ul className="space-y-3">
        {localItems.map(({ entry, proposals }) => (
          <li
            key={entry.id}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div>
              <p className="font-semibold text-sm">{entry.title}</p>
              <p className="text-xs text-[var(--text-muted)]">
                Originally scheduled {new Date(entry.starts_at).toLocaleString()}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {proposals.map((prop) => (
                <button
                  key={prop.action}
                  type="button"
                  disabled={busyId === entry.id}
                  onClick={() => handleApply(entry.id, prop)}
                  title={prop.description}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] min-h-[34px]"
                >
                  {prop.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
