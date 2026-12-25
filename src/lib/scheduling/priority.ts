import type { Priority, TaskStatus } from "@/types/domain";

/**
 * Product-level priority weights (SDD Section 7.2).
 * Stored as single source of truth constants rather than scattered across UI components.
 */
export const PRIORITY_WEIGHTS = {
  deadlineUrgency: 0.3,
  remainingWorkload: 0.3,
  difficulty: 0.2,
  userImportance: 0.2,
} as const;

export const PRIORITY_BANDS = {
  highMin: 70,
  mediumMin: 40,
} as const;

export interface PriorityCalculationInput {
  dueAt: string | null;
  estimatedMinutes: number | null;
  remainingChecklistCount?: number;
  remainingTopicsCount?: number;
  difficulty: number; // 1..5
  userImportance: "critical" | "important" | "optional";
  status: TaskStatus;
  priorityOverride: Priority | null;
  now?: Date;
}

export interface PriorityCalculationResult {
  score: number;
  suggestedPriority: Priority;
  effectivePriority: Priority;
  reason: string;
  factors: {
    deadlineUrgency: number;
    remainingWorkload: number;
    difficulty: number;
    userImportance: number;
  };
}

function clamp100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function computeSuggestedPriority(
  input: PriorityCalculationInput
): PriorityCalculationResult {
  const now = input.now ?? new Date();
  const reasons: string[] = [];

  // 1. Deadline Urgency (0..100)
  let deadlineUrgency = 20;
  if (input.dueAt) {
    const hoursUntilDue = (new Date(input.dueAt).getTime() - now.getTime()) / 3600000;
    if (hoursUntilDue <= 0) {
      deadlineUrgency = 100;
      reasons.push("past due date");
    } else if (hoursUntilDue <= 24) {
      deadlineUrgency = 92;
      reasons.push("due within 24 hours");
    } else if (hoursUntilDue <= 72) {
      deadlineUrgency = 75;
      reasons.push("due within 3 days");
    } else if (hoursUntilDue <= 168) {
      deadlineUrgency = 50;
      reasons.push("due this week");
    } else {
      deadlineUrgency = 25;
    }
  }

  // 2. Remaining Workload (0..100)
  const itemsRemaining = (input.remainingChecklistCount ?? 0) + (input.remainingTopicsCount ?? 0);
  const mins = input.estimatedMinutes ?? 30;
  const workloadRaw = Math.min(100, (mins / 240) * 60 + itemsRemaining * 12);
  const remainingWorkload = clamp100(workloadRaw);
  if (itemsRemaining >= 3) {
    reasons.push(`${itemsRemaining} items remain`);
  } else if (mins >= 120) {
    reasons.push(`${mins} min estimated work`);
  }

  // 3. Difficulty (1..5 -> 20..100)
  const clampedDiff = Math.max(1, Math.min(5, input.difficulty));
  const difficultyScore = clampedDiff * 20;
  if (clampedDiff >= 4) {
    reasons.push("marked high difficulty");
  }

  // 4. User Importance
  const importanceScore =
    input.userImportance === "critical"
      ? 100
      : input.userImportance === "important"
        ? 60
        : 20;
  if (input.userImportance === "critical") {
    reasons.push("marked critical");
  }

  const score = clamp100(
    deadlineUrgency * PRIORITY_WEIGHTS.deadlineUrgency +
      remainingWorkload * PRIORITY_WEIGHTS.remainingWorkload +
      difficultyScore * PRIORITY_WEIGHTS.difficulty +
      importanceScore * PRIORITY_WEIGHTS.userImportance
  );

  const suggestedPriority: Priority =
    score >= PRIORITY_BANDS.highMin
      ? "high"
      : score >= PRIORITY_BANDS.mediumMin
        ? "medium"
        : "low";

  const effectivePriority = input.priorityOverride ?? suggestedPriority;
  const bandLabel = suggestedPriority.charAt(0).toUpperCase() + suggestedPriority.slice(1);
  const reasonText =
    input.priorityOverride !== null
      ? `Manual ${input.priorityOverride} override (suggested ${bandLabel}: ${
          reasons.join(", ") || "balanced workload"
        })`
      : `${bandLabel}: ${reasons.join(" and ") || "standard priority"}`;

  return {
    score,
    suggestedPriority,
    effectivePriority,
    reason: reasonText,
    factors: {
      deadlineUrgency,
      remainingWorkload,
      difficulty: difficultyScore,
      userImportance: importanceScore,
    },
  };
}
