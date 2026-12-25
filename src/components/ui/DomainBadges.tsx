import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Minus,
  XCircle,
} from "lucide-react";
import type { Domain, Priority, TaskStatus } from "@/types/domain";

export function DomainBadge({ domain }: { domain: Domain }) {
  if (domain === "academic") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--academic-border)] bg-[var(--academic-bg)] text-[var(--academic-fg)] px-2.5 py-0.5 text-xs font-semibold">
        <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Academic</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--general-border)] bg-[var(--general-bg)] text-[var(--general-fg)] px-2.5 py-0.5 text-xs font-semibold">
      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
      <span>General</span>
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  if (priority === "high") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--danger-bg)] text-[var(--danger-fg)] px-2.5 py-0.5 text-xs font-semibold">
        <ArrowUp className="h-3 w-3" aria-hidden="true" />
        <span>High</span>
      </span>
    );
  }
  if (priority === "medium") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning-bg)] text-[var(--warning-fg)] px-2.5 py-0.5 text-xs font-semibold">
        <Minus className="h-3 w-3" aria-hidden="true" />
        <span>Medium</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] px-2.5 py-0.5 text-xs font-semibold">
      <ArrowDown className="h-3 w-3" aria-hidden="true" />
      <span>Low</span>
    </span>
  );
}

export function StatusBadge({
  status,
  overdue,
}: {
  status: TaskStatus;
  overdue?: boolean;
}) {
  if (overdue) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--danger-bg)] text-[var(--danger-fg)] px-2.5 py-0.5 text-xs font-semibold">
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Overdue</span>
      </span>
    );
  }
  switch (status) {
    case "completed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] text-[var(--success-fg)] px-2.5 py-0.5 text-xs font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Completed</span>
        </span>
      );
    case "in_progress":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--academic-bg)] text-[var(--academic-fg)] px-2.5 py-0.5 text-xs font-semibold">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>In Progress</span>
        </span>
      );
    case "skipped":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning-bg)] text-[var(--warning-fg)] px-2.5 py-0.5 text-xs font-semibold">
          <span>Skipped</span>
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] px-2.5 py-0.5 text-xs font-semibold">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancelled</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] px-2.5 py-0.5 text-xs font-semibold">
          <span>Not Started</span>
        </span>
      );
  }
}
