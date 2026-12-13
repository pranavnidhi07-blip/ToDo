import type { Domain } from "@/types/domain";

export interface CuratedVisualAsset {
  visual_key: string;
  label: string;
  emoji: string;
  accent: string;
  defaultDomain: Domain;
  defaultCategory: string;
}

export const CURATED_TASK_VISUALS = {
  study: {
    visual_key: "study",
    label: "Study",
    emoji: "📚",
    accent: "indigo",
    defaultDomain: "academic",
    defaultCategory: "study",
  },
  exam: {
    visual_key: "exam",
    label: "Exam & Revision",
    emoji: "📝",
    accent: "violet",
    defaultDomain: "academic",
    defaultCategory: "exam",
  },
  coding: {
    visual_key: "coding",
    label: "Coding & DSA",
    emoji: "💻",
    accent: "teal",
    defaultDomain: "general",
    defaultCategory: "coding",
  },
  course: {
    visual_key: "course",
    label: "Online Course",
    emoji: "🎓",
    accent: "sky",
    defaultDomain: "general",
    defaultCategory: "course",
  },
  project: {
    visual_key: "project",
    label: "Project",
    emoji: "🚀",
    accent: "emerald",
    defaultDomain: "general",
    defaultCategory: "project",
  },
  fitness: {
    visual_key: "fitness",
    label: "Exercise & Walk",
    emoji: "🏃",
    accent: "amber",
    defaultDomain: "general",
    defaultCategory: "fitness",
  },
  badminton: {
    visual_key: "badminton",
    label: "Badminton & Sports",
    emoji: "🏸",
    accent: "lime",
    defaultDomain: "general",
    defaultCategory: "sport",
  },
  meal: {
    visual_key: "meal",
    label: "Meals & Hydration",
    emoji: "🍽️",
    accent: "orange",
    defaultDomain: "general",
    defaultCategory: "meal",
  },
  sleep: {
    visual_key: "sleep",
    label: "Sleep & Rest",
    emoji: "🌙",
    accent: "slate",
    defaultDomain: "general",
    defaultCategory: "rest",
  },
  errand: {
    visual_key: "errand",
    label: "Errands & Household",
    emoji: "🧺",
    accent: "cyan",
    defaultDomain: "general",
    defaultCategory: "household",
  },
  hobby: {
    visual_key: "hobby",
    label: "Hobby & Creative",
    emoji: "🎨",
    accent: "pink",
    defaultDomain: "general",
    defaultCategory: "hobby",
  },
  general: {
    visual_key: "general",
    label: "General Task",
    emoji: "✅",
    accent: "teal",
    defaultDomain: "general",
    defaultCategory: "general",
  },
} as const satisfies Record<string, CuratedVisualAsset>;

export type VisualKey = keyof typeof CURATED_TASK_VISUALS;

const KEYWORD_RULES: Array<{ pattern: RegExp; key: VisualKey }> = [
  { pattern: /\b(exam|midterm|final|quiz|mock test|revision|revise)\b/i, key: "exam" },
  { pattern: /\b(lecture|lab|assignment|homework|syllabus|module|semester|study|subject)\b/i, key: "study" },
  { pattern: /\b(leetcode|dsa|code|coding|algorithm|typescript|python|bug|deploy|repo)\b/i, key: "coding" },
  { pattern: /\b(cisco|coursera|udemy|course|lesson|certificate)\b/i, key: "course" },
  { pattern: /\b(hackathon|project|milestone|portfolio|client)\b/i, key: "project" },
  { pattern: /\b(badminton|tennis|cricket|football|match)\b/i, key: "badminton" },
  { pattern: /\b(gym|workout|walk|run|jog|yoga|stretch|exercise)\b/i, key: "fitness" },
  { pattern: /\b(breakfast|lunch|dinner|meal|cook|hydrate)\b/i, key: "meal" },
  { pattern: /\b(sleep|nap|rest|wind down)\b/i, key: "sleep" },
  { pattern: /\b(grocery|errand|clean|laundry|appointment|bill|payment)\b/i, key: "errand" },
  { pattern: /\b(music|guitar|paint|draw|read|hobby)\b/i, key: "hobby" },
];

export function isAllowedVisualKey(key: string): key is VisualKey {
  return Object.prototype.hasOwnProperty.call(CURATED_TASK_VISUALS, key);
}

export function classifyTaskText(title: string, description?: string | null): CuratedVisualAsset {
  const haystack = `${title} ${description ?? ""}`.trim();
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(haystack)) {
      return CURATED_TASK_VISUALS[rule.key];
    }
  }
  return CURATED_TASK_VISUALS.general;
}
