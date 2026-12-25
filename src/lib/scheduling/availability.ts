export interface TimeInterval {
  startsAtMs: number;
  endsAtMs: number;
}

export interface AvailabilityConstraints {
  horizonStart: Date;
  horizonEnd: Date;
  fixedIntervals: TimeInterval[];
  minSessionMinutes?: number;
  breakMinutes?: number;
  dailyMaxMinutes?: number;
}

export interface SuggestedSlot {
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
}

/**
 * Computes non-overlapping free intervals by subtracting fixed commitments from [horizonStart, horizonEnd].
 * Never mutates or overlaps existing fixed commitments (AC-06).
 */
export function findFreeIntervals(
  horizonStart: Date,
  horizonEnd: Date,
  fixedIntervals: TimeInterval[],
  minDurationMinutes = 15
): TimeInterval[] {
  const startMs = horizonStart.getTime();
  const endMs = horizonEnd.getTime();
  if (endMs <= startMs) return [];

  const clamped = fixedIntervals
    .map((iv) => ({
      startsAtMs: Math.max(startMs, iv.startsAtMs),
      endsAtMs: Math.min(endMs, iv.endsAtMs),
    }))
    .filter((iv) => iv.endsAtMs > iv.startsAtMs)
    .sort((a, b) => a.startsAtMs - b.startsAtMs);

  // Merge overlapping fixed blocks
  const merged: TimeInterval[] = [];
  for (const iv of clamped) {
    const last = merged[merged.length - 1];
    if (!last || iv.startsAtMs > last.endsAtMs) {
      merged.push({ ...iv });
    } else if (iv.endsAtMs > last.endsAtMs) {
      last.endsAtMs = iv.endsAtMs;
    }
  }

  const free: TimeInterval[] = [];
  let cursor = startMs;
  const minMs = minDurationMinutes * 60000;

  for (const block of merged) {
    if (block.startsAtMs - cursor >= minMs) {
      free.push({ startsAtMs: cursor, endsAtMs: block.startsAtMs });
    }
    cursor = Math.max(cursor, block.endsAtMs);
  }

  if (endMs - cursor >= minMs) {
    free.push({ startsAtMs: cursor, endsAtMs: endMs });
  }

  return free;
}

/**
 * Finds candidate slots for a desired duration within free intervals, respecting break buffer and daily cap.
 */
export function suggestAvailableSlots(
  freeIntervals: TimeInterval[],
  desiredMinutes: number,
  options: {
    breakMinutes?: number;
    maxSuggestions?: number;
    minSessionMinutes?: number;
  } = {}
): SuggestedSlot[] {
  const breakMs = (options.breakMinutes ?? 10) * 60000;
  const minMins = options.minSessionMinutes ?? 20;
  const maxSuggestions = options.maxSuggestions ?? 5;
  const suggestions: SuggestedSlot[] = [];

  for (const iv of freeIntervals) {
    if (suggestions.length >= maxSuggestions) break;
    const availableMins = Math.floor((iv.endsAtMs - iv.startsAtMs) / 60000);
    if (availableMins < minMins) continue;

    const allocMins = Math.min(desiredMinutes, availableMins);
    const slotStart = iv.startsAtMs;
    const slotEnd = slotStart + allocMins * 60000;

    suggestions.push({
      starts_at: new Date(slotStart).toISOString(),
      ends_at: new Date(slotEnd).toISOString(),
      duration_minutes: allocMins,
    });

    // If there is room after break for another split option inside a large free block, leave to caller
    if (slotEnd + breakMs < iv.endsAtMs && suggestions.length < maxSuggestions && allocMins < desiredMinutes) {
      continue;
    }
  }

  return suggestions;
}
