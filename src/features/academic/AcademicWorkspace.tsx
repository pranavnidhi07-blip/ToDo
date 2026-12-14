"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, GraduationCap, Plus, Trash2 } from "lucide-react";
import { AnimatedProgressBar, EmptyState } from "@/components/ui/StateViews";
import { useToast } from "@/components/ui/ToastProvider";
import type { SubjectRecord } from "@/types/domain";

const SUBJECT_COLORS = [
  { id: "indigo", ring: "border-indigo-400", pill: "bg-indigo-500" },
  { id: "violet", ring: "border-violet-400", pill: "bg-violet-500" },
  { id: "teal", ring: "border-teal-400", pill: "bg-teal-500" },
  { id: "emerald", ring: "border-emerald-400", pill: "bg-emerald-500" },
  { id: "amber", ring: "border-amber-400", pill: "bg-amber-500" },
  { id: "rose", ring: "border-rose-400", pill: "bg-rose-500" },
];

const SUBJECT_ICONS = ["📚", "💻", "🧪", "📐", "🧠", "⚡"];

export function AcademicWorkspace({
  initialSubjects,
  completedStudyMinutes,
}: {
  initialSubjects: SubjectRecord[];
  completedStudyMinutes: number;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [subjects, setSubjects] = useState<SubjectRecord[]>(initialSubjects);
  const [studyMinutes, setStudyMinutes] = useState(completedStudyMinutes);
  const [name, setName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [difficulty, setDifficulty] = useState("3");
  const [selectedColor, setSelectedColor] = useState("indigo");
  const [selectedIcon, setSelectedIcon] = useState("📚");
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [subtopicDrafts, setSubtopicDrafts] = useState<Record<string, string>>({});
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});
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
    const json = await res.json().catch(() => null);
    const newId = json?.data?.subject?.id as string | undefined;
    if (newId && (selectedColor !== "indigo" || selectedIcon !== "📚")) {
      await fetch("/api/academic/subjects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: newId, color: selectedColor, icon: selectedIcon }),
      });
    }
    setName("");
    setExamDate("");
    showToast({ message: "Subject created with 5 default modules." });
    await refresh();
  }

  async function updateSubjectStyle(subjectId: string, color: string, icon: string) {
    const res = await fetch("/api/academic/subjects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: subjectId, color, icon }),
    });
    if (res.ok) await refresh();
  }

  async function deleteSubject(subject: SubjectRecord) {
    if (!window.confirm(`Delete subject "${subject.name}" and its modules/topics?`)) return;
    const res = await fetch(`/api/academic/subjects?id=${subject.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast({ message: `Deleted "${subject.name}".` });
      await refresh();
    }
  }

  async function addTopic(moduleId: string, parentTopicId?: string) {
    const key = parentTopicId ?? moduleId;
    const rawTitle = parentTopicId ? subtopicDrafts[key] : topicDrafts[key];
    const title = (rawTitle ?? "").trim();
    if (!title) return;
    const res = await fetch("/api/academic/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module_id: moduleId,
        parent_topic_id: parentTopicId ?? null,
        title,
      }),
    });
    if (res.ok) {
      if (parentTopicId) {
        setSubtopicDrafts((prev) => ({ ...prev, [key]: "" }));
      } else {
        setTopicDrafts((prev) => ({ ...prev, [key]: "" }));
      }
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

  async function addModule(subjectId: string) {
    const count = subjects.find((s) => s.id === subjectId)?.modules?.length ?? 0;
    const res = await fetch("/api/academic/modules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject_id: subjectId, title: `Module ${count + 1}` }),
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
            Manage subjects, custom icons &amp; colours, modules, topics, subtopics, and study progress separately.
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

      {/* Create Subject with Colour & Icon */}
      <form
        onSubmit={createSubject}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-4 items-end">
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
              {[1, 2, 3, 4, 5].map((d) => (
                <option key={d} value={d}>
                  Diff {d}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
            >
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-muted)] font-medium">Colour:</span>
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={`Select ${c.id} colour`}
                onClick={() => setSelectedColor(c.id)}
                className={`h-6 w-6 rounded-full ${c.pill} ${
                  selectedColor === c.id ? "ring-2 ring-offset-2 ring-[var(--accent-primary)]" : ""
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-muted)] font-medium">Icon:</span>
            {SUBJECT_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setSelectedIcon(ic)}
                className={`h-7 w-7 rounded-lg border text-sm ${
                  selectedIcon === ic
                    ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                    : "border-[var(--border-subtle)]"
                }`}
              >
                {ic}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Subjects & Modules */}
      {subjects.length === 0 ? (
        <EmptyState
          title="No academic subjects yet"
          description="Add a subject above—ToDo creates 5 editable syllabus modules automatically."
          illustration="/illustrations/study.svg"
        />
      ) : (
        <div className="space-y-5">
          {subjects.map((subject) => {
            const allTopics = (subject.modules ?? []).flatMap((m) => m.topics ?? []);
            const doneTopics = allTopics.filter((t) => t.status === "completed").length;
            const pct = allTopics.length > 0 ? (doneTopics / allTopics.length) * 100 : 0;
            const colorObj =
              SUBJECT_COLORS.find((c) => c.id === subject.color) ?? SUBJECT_COLORS[0]!;

            return (
              <section
                key={subject.id}
                className={`rounded-2xl border-2 ${colorObj.ring} bg-[var(--bg-surface)] p-5 space-y-4`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{subject.icon ?? "📚"}</span>
                    <div>
                      <h2 className="text-lg font-bold">{subject.name}</h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        {(subject.modules ?? []).length} modules · Difficulty {subject.difficulty}/5
                        {subject.exam_at
                          ? ` · Exam ${new Date(subject.exam_at).toLocaleDateString()}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Change colour for ${subject.name}`}
                      value={subject.color ?? "indigo"}
                      onChange={(e) =>
                        updateSubjectStyle(subject.id, e.target.value, subject.icon ?? "📚")
                      }
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs"
                    >
                      {SUBJECT_COLORS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => addModule(subject.id)}
                      className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                    >
                      + Module
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete subject ${subject.name}`}
                      onClick={() => deleteSubject(subject)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <AnimatedProgressBar
                  percent={pct}
                  colorClass={colorObj.pill}
                  label={`${doneTopics} of ${allTopics.length} topics completed`}
                />

                <div className="grid gap-3 md:grid-cols-2">
                  {(subject.modules ?? []).map((mod) => {
                    const isCollapsed = Boolean(collapsedModules[mod.id]);
                    const topLevelTopics = (mod.topics ?? []).filter((t) => !t.parent_topic_id);
                    const subtopicsByParent = new Map<string, typeof topLevelTopics>();
                    for (const t of mod.topics ?? []) {
                      if (t.parent_topic_id) {
                        const arr = subtopicsByParent.get(t.parent_topic_id) ?? [];
                        arr.push(t);
                        subtopicsByParent.set(t.parent_topic_id, arr);
                      }
                    }

                    return (
                      <div
                        key={mod.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedModules((prev) => ({
                                ...prev,
                                [mod.id]: !isCollapsed,
                              }))
                            }
                            className="flex items-center gap-1.5 font-semibold text-sm text-left"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                            <span>{mod.title}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${mod.title}`}
                            onClick={() => deleteModule(mod.id)}
                            className="text-[var(--danger-fg)] hover:opacity-80 p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {!isCollapsed && (
                          <>
                            <ul className="space-y-2">
                              {topLevelTopics.map((topic) => (
                                <li key={topic.id} className="space-y-1">
                                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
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

                                  {/* Nested subtopics */}
                                  <ul className="pl-5 space-y-1">
                                    {(subtopicsByParent.get(topic.id) ?? []).map((sub) => (
                                      <li key={sub.id}>
                                        <label className="inline-flex items-center gap-2 text-[11px] text-[var(--text-muted)] cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={sub.status === "completed"}
                                            onChange={() =>
                                              toggleTopicStatus(sub.id, sub.status)
                                            }
                                            className="h-3 w-3 rounded"
                                          />
                                          <span
                                            className={
                                              sub.status === "completed" ? "line-through" : ""
                                            }
                                          >
                                            {sub.title}
                                          </span>
                                        </label>
                                      </li>
                                    ))}
                                    <li className="flex gap-1">
                                      <input
                                        aria-label={`Add subtopic to ${topic.title}`}
                                        value={subtopicDrafts[topic.id] ?? ""}
                                        onChange={(e) =>
                                          setSubtopicDrafts((prev) => ({
                                            ...prev,
                                            [topic.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="+ subtopic..."
                                        className="flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => addTopic(mod.id, topic.id)}
                                        className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px]"
                                      >
                                        +
                                      </button>
                                    </li>
                                  </ul>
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
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
