"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Compass, Plus } from "lucide-react";
import type { ProjectCourseRecord } from "@/types/domain";

export function GeneralWorkspace({
  initialItems,
}: {
  initialItems: ProjectCourseRecord[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<ProjectCourseRecord[]>(initialItems);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ProjectCourseRecord["type"]>("coding_dsa");
  const [provider, setProvider] = useState("");

  async function refresh() {
    const res = await fetch("/api/general/projects");
    if (res.ok) {
      const json = await res.json();
      setItems(json.data.items ?? []);
    }
    router.refresh();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/general/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: "general",
        type,
        title: title.trim(),
        provider_name: provider.trim() || null,
      }),
    });
    if (res.ok) {
      setTitle("");
      setProvider("");
      await refresh();
    }
  }

  async function incrementCounter(
    item: ProjectCourseRecord,
    field: "problems_solved_count" | "lessons_completed_count"
  ) {
    const res = await fetch("/api/general/projects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        [field]: item[field] + 1,
      }),
    });
    if (res.ok) await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-[var(--general-fg)]">
          <Compass className="h-6 w-6" aria-hidden="true" />
          <span>General Activities &amp; Skills</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Track coding/DSA practice, courses, personal projects, sports, and hobbies with simple manual logging—no external account scraping.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid gap-3 sm:grid-cols-4 items-end"
      >
        <div className="sm:col-span-2">
          <label htmlFor="gen-title" className="block text-xs font-medium mb-1">
            Activity / Project / Course Title
          </label>
          <input
            id="gen-title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., LeetCode Blind 75 or Cisco Networking Basics"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
          />
        </div>
        <div>
          <label htmlFor="gen-type" className="block text-xs font-medium mb-1">
            Category
          </label>
          <select
            id="gen-type"
            value={type}
            onChange={(e) => setType(e.target.value as ProjectCourseRecord["type"])}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
          >
            <option value="coding_dsa">Coding / DSA</option>
            <option value="online_course">Online Course</option>
            <option value="personal_project">Personal Project</option>
            <option value="hackathon">Hackathon / Event</option>
            <option value="sport_fitness">Sports / Badminton</option>
            <option value="hobby">Hobby</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Activity</span>
        </button>
      </form>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <p className="font-semibold">No general projects or skills tracked yet</p>
          <p className="text-sm text-[var(--text-muted)]">
            Add a coding goal, course, personal project, or sports routine above.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[var(--general-border)] bg-[var(--bg-surface)] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase text-[var(--general-fg)]">
                    {item.type.replace("_", " ")}
                  </span>
                  <h2 className="text-base font-bold">{item.title}</h2>
                </div>
                <span className="text-xs font-medium capitalize rounded-md bg-[var(--bg-elevated)] px-2 py-0.5">
                  {item.status.replace("_", " ")}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => incrementCounter(item, "problems_solved_count")}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                >
                  Problems Solved: {item.problems_solved_count} (+1)
                </button>
                <button
                  type="button"
                  onClick={() => incrementCounter(item, "lessons_completed_count")}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                >
                  Lessons Completed: {item.lessons_completed_count} (+1)
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
