"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Calendar, Check, Loader2, Sparkles } from "lucide-react";
import { DateTimePicker } from "@/components/ui/DateTimePicker";
import { useToast } from "@/components/ui/ToastProvider";
import type { ExamPlanDraftResult } from "@/lib/scheduling/exam-planner";
import type { SubjectRecord } from "@/types/domain";

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function ExamPlannerWorkspace({
  subjects: initialSubjects,
}: {
  subjects: SubjectRecord[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [subjects, setSubjects] = useState<SubjectRecord[]>(initialSubjects);
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    initialSubjects.find((s) => Boolean(s.exam_at))?.id ?? initialSubjects[0]?.id ?? ""
  );
  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId);
  const [examDateLocal, setExamDateLocal] = useState(() =>
    toLocalInput(selectedSubject?.exam_at ?? null)
  );
  const [savingExamDate, setSavingExamDate] = useState(false);
  const [bufferDays, setBufferDays] = useState(1);
  const [noStudyOnExamDay, setNoStudyOnExamDay] = useState(true);
  const [allowExamDayReview, setAllowExamDayReview] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(240);
  const [includeAllExams, setIncludeAllExams] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [planId, setPlanId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExamPlanDraftResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function saveExamDate() {
    if (!selectedSubjectId) return;
    setSavingExamDate(true);
    setErrorMsg(null);
    try {
      const nextIso = examDateLocal ? new Date(examDateLocal).toISOString() : null;
      const res = await fetch("/api/academic/subjects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedSubjectId, exam_at: nextIso }),
      });
      if (!res.ok) {
        setErrorMsg("Could not save exam date.");
        return;
      }
      setSubjects((prev) =>
        prev.map((s) => (s.id === selectedSubjectId ? { ...s, exam_at: nextIso } : s))
      );
      showToast({ message: "Exam date & time saved." });
      router.refresh();
    } finally {
      setSavingExamDate(false);
    }
  }

  async function generateDraft() {
    if (!selectedSubjectId) return;
    setGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/exams/${selectedSubjectId}/generate-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revision_buffer_days: bufferDays,
          no_study_on_exam_day: noStudyOnExamDay,
          allow_exam_day_review: allowExamDayReview,
          daily_study_limit_minutes: dailyLimit,
          include_other_exam_subjects: includeAllExams,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(json?.error?.message ?? "Could not generate draft plan.");
        return;
      }
      setPlanId(json.data.plan.id);
      setDraft(json.data.draft);
    } finally {
      setGenerating(false);
    }
  }

  async function approveDraft() {
    if (!planId || !draft || !selectedSubjectId) return;
    setApproving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/exams/${selectedSubjectId}/approve-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_id: planId,
          replace_future: true,
          sessions: draft.sessions.map((s) => ({
            title: s.title,
            kind: s.kind,
            starts_at: s.starts_at,
            ends_at: s.ends_at,
            timezone: s.timezone,
            notes: s.notes,
          })),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(json?.error?.message ?? "Failed to approve plan.");
        return;
      }
      setStatusMsg(
        `Approved and scheduled ${json.data.inserted_sessions} exam preparation sessions.`
      );
      setDraft(null);
      setPlanId(null);
      router.refresh();
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-[var(--academic-fg)]">
          <BookOpenCheck className="h-6 w-6" aria-hidden="true" />
          <span>Smart Exam Plan Generator</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Generates draft schedules respecting your fixed commitments, revision-only buffer, and exam-day protection. Nothing is saved until you approve.
        </p>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl bg-[var(--success-bg)] text-[var(--success-fg)] p-3.5 text-sm font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="rounded-xl bg-[var(--danger-bg)] text-[var(--danger-fg)] p-3.5 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {subjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <p className="font-semibold">No subjects added yet</p>
          <p className="text-sm text-[var(--text-muted)]">
            Add a subject in the Academic workspace first to set its exam date and generate a study plan.
          </p>
        </div>
      ) : (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 items-end">
            <div>
              <label htmlFor="ex-subj" className="block text-xs font-medium mb-1">
                Exam Subject
              </label>
              <select
                id="ex-subj"
                value={selectedSubjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedSubjectId(id);
                  const found = subjects.find((s) => s.id === id);
                  setExamDateLocal(toLocalInput(found?.exam_at ?? null));
                }}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm min-h-[44px]"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{" "}
                    {s.exam_at
                      ? `(${new Date(s.exam_at).toLocaleDateString()})`
                      : "(No exam date set)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
              <DateTimePicker
                label="Exam Date & Time"
                value={examDateLocal}
                onChange={setExamDateLocal}
                className="flex-1"
              />
              <button
                type="button"
                disabled={savingExamDate}
                onClick={saveExamDate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] min-h-[42px]"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>{savingExamDate ? "Saving..." : "Set Date"}</span>
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ex-buf" className="block text-xs font-medium mb-1">
                Revision-Only Buffer (days)
              </label>
              <input
                id="ex-buf"
                type="number"
                min={0}
                max={14}
                value={bufferDays}
                onChange={(e) => setBufferDays(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="ex-cap" className="block text-xs font-medium mb-1">
                Daily Study Cap (minutes)
              </label>
              <input
                id="ex-cap"
                type="number"
                min={30}
                max={720}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={noStudyOnExamDay}
                onChange={(e) => setNoStudyOnExamDay(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>No regular study on exam day (default)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowExamDayReview}
                onChange={(e) => setAllowExamDayReview(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Allow optional short pre-exam review</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAllExams}
                onChange={(e) => setIncludeAllExams(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Balance across all upcoming exams</span>
            </label>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={generateDraft}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>Generate Draft Plan</span>
          </button>
        </section>
      )}

      {/* Draft Preview & Approval */}
      {draft && (
        <section className="rounded-2xl border border-[var(--accent-primary)] bg-[var(--bg-surface)] p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Draft Plan Preview ({draft.sessions.length} sessions)</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Preserving {draft.diff.kept_completed_count} completed session(s) · Replacing{" "}
                {draft.diff.removed_future_count} uncompleted future plan slot(s).
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm min-h-[44px]"
              >
                Discard Draft
              </button>
              <button
                type="button"
                disabled={approving}
                onClick={approveDraft}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
              >
                {approving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>Approve &amp; Schedule</span>
              </button>
            </div>
          </div>

          {draft.unscheduled_topics.length > 0 && (
            <div role="alert" className="rounded-xl bg-[var(--warning-bg)] text-[var(--warning-fg)] p-4 space-y-1.5 text-xs">
              <p className="font-bold">
                Estimated syllabus gap: {draft.estimated_gap_minutes} minutes could not fit before the revision buffer
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {draft.unscheduled_topics.map((u) => (
                  <li key={u.topic_id}>
                    <strong>{u.title}</strong> ({u.remaining_minutes} min) — {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ul className="divide-y divide-[var(--border-subtle)]">
            {draft.sessions.map((s, idx) => (
              <li key={`${s.starts_at}-${idx}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-medium">{s.title}</span>
                  <p className="text-xs text-[var(--text-muted)]">
                    {new Date(s.starts_at).toLocaleString()} –{" "}
                    {new Date(s.ends_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <span className="text-xs uppercase font-semibold rounded-md bg-[var(--academic-bg)] text-[var(--academic-fg)] px-2.5 py-0.5">
                  {s.kind}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
