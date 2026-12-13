import {
  findFreeIntervals,
  suggestAvailableSlots,
  type SuggestedSlot,
  type TimeInterval,
} from "@/lib/scheduling/availability";
import type { ScheduleEntryRecord } from "@/types/domain";

export type RecoveryActionType =
  | "reschedule_later_today"
  | "reschedule_tomorrow"
  | "shorten"
  | "split"
  | "skip"
  | "keep_pending";

export interface RecoveryProposal {
  action: RecoveryActionType;
  label: string;
  description: string;
  suggestedSlots?: SuggestedSlot[];
}

/**
 * Builds user-approved recovery proposals for a missed session without ever mutating it automatically (AC-08).
 */
export function buildRecoveryProposals(
  missedEntry: Pick<ScheduleEntryRecord, "id" | "title" | "starts_at" | "ends_at">,
  fixedEntries: Array<Pick<ScheduleEntryRecord, "starts_at" | "ends_at" | "status">>,
  now: Date = new Date()
): RecoveryProposal[] {
  const originalDurationMins = Math.max(
    15,
    Math.round(
      (new Date(missedEntry.ends_at).getTime() - new Date(missedEntry.starts_at).getTime()) / 60000
    )
  );

  const fixedIntervals: TimeInterval[] = fixedEntries
    .filter((e) => e.status === "scheduled" || e.status === "in_progress")
    .map((e) => ({
      startsAtMs: new Date(e.starts_at).getTime(),
      endsAtMs: new Date(e.ends_at).getTime(),
    }));

  const endOfToday = new Date(now);
  endOfToday.setHours(22, 30, 0, 0);

  const tomorrowStart = new Date(now);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  tomorrowStart.setHours(7, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrowStart);
  tomorrowEnd.setHours(22, 0, 0, 0);

  const freeToday =
    endOfToday > now ? findFreeIntervals(now, endOfToday, fixedIntervals, 15) : [];
  const freeTomorrow = findFreeIntervals(tomorrowStart, tomorrowEnd, fixedIntervals, 15);

  const todayFullSlots = suggestAvailableSlots(freeToday, originalDurationMins, {
    maxSuggestions: 2,
    minSessionMinutes: originalDurationMins,
  });
  const shortenedMins = Math.max(20, Math.round(originalDurationMins / 2));
  const todayShortSlots = suggestAvailableSlots(freeToday, shortenedMins, {
    maxSuggestions: 2,
    minSessionMinutes: 20,
  });
  const tomorrowSlots = suggestAvailableSlots(freeTomorrow, originalDurationMins, {
    maxSuggestions: 2,
    minSessionMinutes: 20,
  });

  const proposals: RecoveryProposal[] = [];

  if (todayFullSlots.length > 0) {
    proposals.push({
      action: "reschedule_later_today",
      label: "Reschedule later today",
      description: `Move ${originalDurationMins} min session into an open slot today.`,
      suggestedSlots: todayFullSlots,
    });
  }

  if (tomorrowSlots.length > 0) {
    proposals.push({
      action: "reschedule_tomorrow",
      label: "Reschedule tomorrow",
      description: `Place ${originalDurationMins} min session into tomorrow's open schedule.`,
      suggestedSlots: tomorrowSlots,
    });
  }

  if (todayShortSlots.length > 0 && originalDurationMins >= 40) {
    proposals.push({
      action: "shorten",
      label: `Shorten to ${shortenedMins} min`,
      description: "Fit a lighter catch-up session without overloading today.",
      suggestedSlots: todayShortSlots,
    });
  }

  if (originalDurationMins >= 60 && tomorrowSlots.length > 0) {
    proposals.push({
      action: "split",
      label: "Split into 2 smaller sessions",
      description: `Divide into two ${shortenedMins}-minute blocks across free windows.`,
      suggestedSlots: [...todayShortSlots.slice(0, 1), ...tomorrowSlots.slice(0, 1)],
    });
  }

  proposals.push({
    action: "skip",
    label: "Skip & keep in History",
    description: "Mark this occurrence as skipped while preserving your history record.",
  });

  proposals.push({
    action: "keep_pending",
    label: "Leave pending recovery",
    description: "Keep visible so you can decide later.",
  });

  return proposals;
}
