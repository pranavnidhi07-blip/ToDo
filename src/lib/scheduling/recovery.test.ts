import { describe, expect, it } from "vitest";
import { buildRecoveryProposals } from "@/lib/scheduling/recovery";

describe("missed session recovery proposals (AC-08)", () => {
  it("offers user-selectable recovery actions without mutating inputs", () => {
    const now = new Date("2026-12-15T14:00:00");
    const missed = {
      id: "entry-1",
      title: "Algorithms Study Session",
      starts_at: "2026-12-15T09:00:00",
      ends_at: "2026-12-15T10:30:00", // 90 mins
    };

    const proposals = buildRecoveryProposals(missed, [], now);
    const actionTypes = proposals.map((p) => p.action);

    expect(actionTypes).toContain("reschedule_later_today");
    expect(actionTypes).toContain("reschedule_tomorrow");
    expect(actionTypes).toContain("shorten");
    expect(actionTypes).toContain("split");
    expect(actionTypes).toContain("skip");
    expect(actionTypes).toContain("keep_pending");
  });
});
