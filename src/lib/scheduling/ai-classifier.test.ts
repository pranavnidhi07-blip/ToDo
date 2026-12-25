import { describe, expect, it } from "vitest";
import { classifyTaskWithOptionalAi } from "@/lib/scheduling/ai-classifier";

describe("optional AI classifier fallback (SDD 5.8)", () => {
  it("uses deterministic classification without calling AI when matched", async () => {
    let called = false;
    const res = await classifyTaskWithOptionalAi("LeetCode DP practice", null, {
      aiEnabled: true,
      adapter: {
        async classifyAmbiguous() {
          called = true;
          return { visual_key: "hobby" };
        },
      },
    });
    expect(called).toBe(false);
    expect(res.visual_key).toBe("coding");
  });

  it("rejects non-allowlisted AI visual keys and falls back safely", async () => {
    const res = await classifyTaskWithOptionalAi("Mystery ambiguous task", null, {
      aiEnabled: true,
      adapter: {
        async classifyAmbiguous() {
          return { visual_key: "custom_generated_image_123" };
        },
      },
    });
    expect(res.visual_key).toBe("general");
  });

  it("accepts valid allowlisted AI suggestion for ambiguous text when enabled", async () => {
    const res = await classifyTaskWithOptionalAi("Prepare slides for club demo", null, {
      aiEnabled: true,
      adapter: {
        async classifyAmbiguous() {
          return { visual_key: "project" };
        },
      },
    });
    expect(res.visual_key).toBe("project");
  });
});
