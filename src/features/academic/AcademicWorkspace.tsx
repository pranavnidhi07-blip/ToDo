"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, GraduationCap, Plus, Trash2 } from "lucide-react";
import type { SubjectRecord } from "@/types/domain";

export function AcademicWorkspace({
  initialSubjects,
  completedStudyMinutes,
}: {
  initialSubjects: SubjectRecord[];
  completedStudyMinutes: number;
}) {
  const router = useRouter();
  const [subjects, setSubjects] = useState<SubjectRecord[]>(initialSubjects);
  const [studyMinutes, setStudyMinutes] = useState(completedStudyMinutes);
  const [name, setName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [difficulty, setDifficulty] = useState("3");
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/academic/subjects");
    if (res.ok) {
      const json = await res.json();
      setSubjects(json.data.subjects ?? []);
      setStudyMinutes(json.data.completed_study_minutes ?? 0);
    }
    router.refresh();
  }

  async function createSubject(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/academic/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        exam_at: examDate ? new Date(examDate).toISOString() : null,
        difficulty: Number(difficulty),
      }),
    });
    if (!res.ok) {
      setErrorMsg("Could not create subject.");
      return;
    }
    setName("");
    setExamDate("");
    await refresh();
  }

  async function addTopic(moduleId: string) {
    const title = (topicDrafts[moduleId] ?? "").trim();
    if (!title) return;
    const res = await fetch("/api/academic/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ module_id: moduleId, title }),
    });
    if (res.ok) {
      setTopicDrafts((prev) => ({ ...prev, [moduleId]: "" }));
      await refresh();
    }
  }

  async function toggleTopicStatus(topicId: string, current: string) {
    const next = current === "completed" ? "not_started" : "completed";
    const res = await fetch("/api/academic/topics", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: topicId, status: next }),
    });
    if (res.ok) await refresh();
  }

  async function deleteModule(moduleId: string) {
    let res = await fetch(`/api/academic/modules?id=${moduleId}`, { method: "DELETE" });
    if (res.status === 409) {
      if (!window.confirm("This module has topic progress. Remove it anyway?")) return;
      res = await fetch(`/api/academic/modules?id=${moduleId}&confirm=true`, {
        method: "DELETE",
      });
    }
    if (res.ok) await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-[var(--academic-fg)]">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
            <span>Academic Workspace</span>
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Manage subjects (5 default modules each), syllabus topics, exams, and study progress separately from General tasks.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--academic-border)] bg-[var(--academic-bg)] px-4 py-2 text-sm font-semibold text-[var(--academic-fg)]">
          Completed Study Time: {Math.round((studyMinutes / 60) * 10) / 10}h
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Create Subject */}
      <form
        onSubmit={createSubject}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid gap-3 sm:grid-cols-4 items-end"
      >
        <div className="sm:col-span-2">
          <label htmlFor="subj-name" className="block text-xs font-medium mb-1">
            New Subject Name
          </label>
          <input
            id="subj-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Operating Systems"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
          />
        </div>
        <div>
          <label htmlFor="subj-exam" className="block text-xs font-medium mb-1">
            Exam Date (optional)
          </label>
          <input
            id="subj-exam"
            type="datetime-local"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[44px]"
          />
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-sm min-h-[44px]"
          >
            <option value="1">Diff 1</option>
            <option value="2">Diff 2</option>
            <option value="3">Diff 3</option>
            <option value="4">Diff 4</option>
            <option value="5">Diff 5</option>
          </select>
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {/* Subjects & 5 Default Modules */}
      {subjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <BookOpen className="h-8 w-8 mx-auto text-[var(--text-muted)]" aria-hidden="true" />
          <p className="font-semibold">No subjects added yet</p>
          <p className="text-sm text-[var(--text-muted)]">
            Adding a subject automatically creates 5 editable syllabus modules ready for topics.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {subjects.map((subject) => {
            const allTopics = (subject.modules ?? []).flatMap((m) => m.topics ?? []);
            const doneTopics = allTopics.filter((t) => t.status === "completed").length;
            return (
              <section
                key={subject.id}
                className="rounded-2xl border border-[var(--academic-border)] bg-[var(--bg-surface)] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold">{subject.name}</h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Difficulty {subject.difficulty}/5
                      {subject.exam_at
                        ? ` · Exam ${new Date(subject.exam_at).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <span className="text-xs font-semibold rounded-full bg-[var(--academic-bg)] text-[var(--academic-fg)] px-3 py-1">
                    {doneTopics} / {allTopics.length} topics completed
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {(subject.modules ?? []).map((mod) => (
                    <div
                      key={mod.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{mod.title}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${mod.title}`}
                          onClick={() => deleteModule(mod.id)}
                          className="text-[var(--danger-fg)] hover:opacity-80 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <ul className="space-y-1">
                        {(mod.topics ?? []).map((topic) => (
                          <li key={topic.id}>
                            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={topic.status === "completed"}
                                onChange={() => toggleTopicStatus(topic.id, topic.status)}
                                className="h-3.5 w-3.5 rounded"
                              />
                              <span
                                className={
                                  topic.status === "completed"
                                    ? "line-through text-[var(--text-muted)]"
                                    : ""
                                }
                              >
                                {topic.title}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>

                      <div className="flex gap-1.5">
                        <input
                          aria-label={`Add topic to ${mod.title}`}
                          value={topicDrafts[mod.id] ?? ""}
                          onChange={(e) =>
                            setTopicDrafts((prev) => ({ ...prev, [mod.id]: e.target.value }))
                          }
                          placeholder="Add topic..."
                          className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => addTopic(mod.id)}
                          className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
