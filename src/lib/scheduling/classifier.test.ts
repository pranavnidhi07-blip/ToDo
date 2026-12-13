import { describe, expect, it } from "vitest";
import { classifyTaskText, isAllowedVisualKey } from "@/lib/scheduling/classifier";

describe("rule-based task classifier", () => {
  it("classifies LeetCode / DSA tasks under coding visual allowlist", () => {
    const res = classifyTaskText("Solve 3 LeetCode graph problems");
    expect(res.visual_key).toBe("coding");
    expect(res.defaultDomain).toBe("general");
    expect(isAllowedVisualKey(res.visual_key)).toBe(true);
  });

  it("classifies exams and assignments under academic domain", () => {
    const res = classifyTaskText("Prepare midterm exam revision notes");
    expect(res.visual_key).toBe("exam");
    expect(res.defaultDomain).toBe("academic");
  });

  it("falls back safely to general allowlist entry", () => {
    const res = classifyTaskText("Organize desk drawer");
    expect(res.visual_key).toBe("general");
    expect(isAllowedVisualKey(res.visual_key)).toBe(true);
  });
});
