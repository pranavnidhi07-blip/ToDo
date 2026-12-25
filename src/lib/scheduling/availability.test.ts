import { describe, expect, it } from "vitest";
import { findFreeIntervals, suggestAvailableSlots } from "@/lib/scheduling/availability";

describe("availability & non-overlap engine (AC-06)", () => {
  it("never suggests slots overlapping fixed lectures or blocks", () => {
    const horizonStart = new Date("2026-12-15T08:00:00Z");
    const horizonEnd = new Date("2026-12-15T14:00:00Z");

    const fixed = [
      {
        startsAtMs: new Date("2026-12-15T09:00:00Z").getTime(),
        endsAtMs: new Date("2026-12-15T11:00:00Z").getTime(),
      },
      {
        startsAtMs: new Date("2026-12-15T12:00:00Z").getTime(),
        endsAtMs: new Date("2026-12-15T13:00:00Z").getTime(),
      },
    ];

    const free = findFreeIntervals(horizonStart, horizonEnd, fixed, 30);
    expect(free).toHaveLength(3); // 08-09, 11-12, 13-14

    const slots = suggestAvailableSlots(free, 60);
    expect(slots.length).toBe(3);
    for (const slot of slots) {
      const s = new Date(slot.starts_at).getTime();
      const e = new Date(slot.ends_at).getTime();
      for (const f of fixed) {
        expect(s < f.endsAtMs && e > f.startsAtMs).toBe(false);
      }
    }
  });
});
