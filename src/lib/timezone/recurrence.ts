import { DateTime } from "luxon";
import { RRule, type Weekday } from "rrule";

export interface RecurrenceTemplateInput {
  id: string;
  title: string;
  domain: "academic" | "general";
  category: string;
  recurrence_rule: string; // e.g., "FREQ=WEEKLY;BYDAY=MO,WE,FR" or "FREQ=DAILY"
  weekdays: number[]; // 0=Sun..6=Sat
  local_start_time: string; // "HH:mm" or "HH:mm:ss"
  local_end_time: string;
  timezone: string;
  active_from: string; // YYYY-MM-DD
  active_until: string | null;
  is_active: boolean;
  is_paused?: boolean;
}

export interface GeneratedOccurrence {
  template_id: string;
  occurrence_key: string; // YYYY-MM-DD in template timezone
  title: string;
  domain: "academic" | "general";
  kind: "routine" | "lecture" | "study";
  starts_at: string; // UTC ISO
  ends_at: string; // UTC ISO
  timezone: string;
}

const JS_DAY_TO_RRULE: Record<number, Weekday> = {
  0: RRule.SU,
  1: RRule.MO,
  2: RRule.TU,
  3: RRule.WE,
  4: RRule.TH,
  5: RRule.FR,
  6: RRule.SA,
};

function parseTimeParts(timeStr: string): { hour: number; minute: number; second: number } {
  const [h = "0", m = "0", s = "0"] = timeStr.split(":");
  return {
    hour: Number.parseInt(h, 10) || 0,
    minute: Number.parseInt(m, 10) || 0,
    second: Number.parseInt(s, 10) || 0,
  };
}

/**
 * Expands a durable recurring schedule template across [windowStartUtc, windowEndUtc]
 * while preserving the intended local wall-clock time across DST transitions (SDD 6.2 & 8.4).
 */
export function expandTemplateOccurrences(
  template: RecurrenceTemplateInput,
  windowStartUtc: Date,
  windowEndUtc: Date,
  existingOccurrenceKeys: ReadonlySet<string> = new Set()
): GeneratedOccurrence[] {
  if (!template.is_active || template.is_paused) {
    return [];
  }

  const tz = template.timezone || "UTC";
  const windowStartLocal = DateTime.fromJSDate(windowStartUtc, { zone: tz }).startOf("day");
  const windowEndLocal = DateTime.fromJSDate(windowEndUtc, { zone: tz }).endOf("day");

  const activeFromLocal = DateTime.fromISO(template.active_from, { zone: tz }).startOf("day");
  const effectiveStart = windowStartLocal > activeFromLocal ? windowStartLocal : activeFromLocal;

  let effectiveEnd = windowEndLocal;
  if (template.active_until) {
    const activeUntilLocal = DateTime.fromISO(template.active_until, { zone: tz }).endOf("day");
    if (activeUntilLocal < effectiveEnd) {
      effectiveEnd = activeUntilLocal;
    }
  }

  if (effectiveEnd < effectiveStart) {
    return [];
  }

  // Build RRule in UTC calendar space purely to enumerate qualifying local calendar dates (YYYY-MM-DD),
  // then project each date into the user's IANA timezone at the exact intended wall-clock time.
  const dtstart = new Date(
    Date.UTC(activeFromLocal.year, activeFromLocal.month - 1, activeFromLocal.day, 0, 0, 0)
  );
  const rangeStart = new Date(
    Date.UTC(effectiveStart.year, effectiveStart.month - 1, effectiveStart.day, 0, 0, 0)
  );
  const rangeEnd = new Date(
    Date.UTC(effectiveEnd.year, effectiveEnd.month - 1, effectiveEnd.day, 23, 59, 59)
  );

  let rule: RRule;
  try {
    const baseOptions = RRule.parseString(template.recurrence_rule);
    rule = new RRule({
      ...baseOptions,
      dtstart,
      ...(template.weekdays.length > 0 && !baseOptions.byweekday
        ? {
            byweekday: template.weekdays
              .map((d) => JS_DAY_TO_RRULE[d])
              .filter((v): v is Weekday => Boolean(v)),
          }
        : {}),
    });
  } catch {
    const byweekday = template.weekdays
      .map((d) => JS_DAY_TO_RRULE[d])
      .filter((v): v is Weekday => Boolean(v));
    rule = new RRule({
      freq: byweekday.length > 0 ? RRule.WEEKLY : RRule.DAILY,
      byweekday: byweekday.length > 0 ? byweekday : undefined,
      dtstart,
    });
  }

  const startParts = parseTimeParts(template.local_start_time);
  const endParts = parseTimeParts(template.local_end_time);

  const occurrences: GeneratedOccurrence[] = [];
  const dates = rule.between(rangeStart, rangeEnd, true);

  for (const d of dates) {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const occurrenceKey = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(
      day
    ).padStart(2, "0")}`;

    if (existingOccurrenceKeys.has(occurrenceKey)) {
      continue;
    }

    const localStart = DateTime.fromObject(
      {
        year: y,
        month: m,
        day,
        hour: startParts.hour,
        minute: startParts.minute,
        second: startParts.second,
      },
      { zone: tz }
    );
    const localEnd = DateTime.fromObject(
      {
        year: y,
        month: m,
        day,
        hour: endParts.hour,
        minute: endParts.minute,
        second: endParts.second,
      },
      { zone: tz }
    );

    if (!localStart.isValid || !localEnd.isValid || localEnd <= localStart) {
      continue;
    }

    const startUtcIso = localStart.toUTC().toISO();
    const endUtcIso = localEnd.toUTC().toISO();
    if (!startUtcIso || !endUtcIso) continue;

    occurrences.push({
      template_id: template.id,
      occurrence_key: occurrenceKey,
      title: template.title,
      domain: template.domain,
      kind: template.category === "lecture" ? "lecture" : template.category === "study" ? "study" : "routine",
      starts_at: startUtcIso,
      ends_at: endUtcIso,
      timezone: tz,
    });
  }

  return occurrences;
}
