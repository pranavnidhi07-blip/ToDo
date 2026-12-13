import { z } from "zod";
import {
  classifyTaskText,
  CURATED_TASK_VISUALS,
  isAllowedVisualKey,
  type CuratedVisualAsset,
} from "@/lib/scheduling/classifier";

const aiSuggestionSchema = z.object({
  visual_key: z.string().refine(isAllowedVisualKey, "visual_key must exist in curated allowlist"),
});

export interface AiClassifierAdapter {
  classifyAmbiguous(title: string, description?: string | null): Promise<{ visual_key: string } | null>;
}

/**
 * Classifies task text using deterministic keyword rules first.
 * Only invokes an optional AI classifier if explicitly enabled AND rule matching fell back to 'general'.
 * All AI suggestions are strictly validated against the curated allowlist (SDD 5.8).
 */
export async function classifyTaskWithOptionalAi(
  title: string,
  description?: string | null,
  options?: {
    aiEnabled?: boolean;
    adapter?: AiClassifierAdapter;
  }
): Promise<CuratedVisualAsset> {
  const deterministic = classifyTaskText(title, description);
  if (deterministic.visual_key !== "general") {
    return deterministic;
  }

  const enabled =
    options?.aiEnabled ?? process.env.ENABLE_AI_CLASSIFIER === "true";
  if (!enabled || !options?.adapter) {
    return deterministic;
  }

  try {
    const raw = await options.adapter.classifyAmbiguous(title, description);
    const parsed = aiSuggestionSchema.safeParse(raw);
    if (!parsed.success) {
      return deterministic;
    }
    return CURATED_TASK_VISUALS[parsed.data.visual_key];
  } catch {
    return deterministic;
  }
}
