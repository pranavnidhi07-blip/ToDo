"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Pause, Play, Plus, Repeat, SkipForward } from "lucide-react";
import { DomainBadge } from "@/components/ui/DomainBadges";
import type {
  RoutineActivityTemplate,
  RoutineCatalogItem,
  ScheduleTemplateRecord,
} from "@/types/domain";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function RoutinesWorkspace({
  catalog,
  initialTemplates,
  timezone,
}: {
  catalog: RoutineCatalogItem[];
  initialTemplates: ScheduleTemplateRecord[];
  timezone: string;
}) {
  const router = useRouter();
  const [templates, setTemplates] = useState<ScheduleTemplateRecord[]>(initialTemplates);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [draftActivities, setDraftActivities] = useState<RoutineActivityTemplate[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Custom single template quick-add
  const [customTitle, setCustomTitle] = useState("");
  const [customStart, setCustomStart] = useState("07:30");
  const [customEnd, setCustomEnd] = useState("08:15");
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);

  async function refreshTemplates() {
    const res = await fetch("/api/schedule-templates");
    if (res.ok) {
      const json = await res.json();
      setTemplates(json.data.templates ?? []);
    }
    router.refresh();
  }

  function selectCatalogItem(item: RoutineCatalogItem) {
    setSelectedSlug(item.slug);
    setDraftActivities(item.activity_definition.map((a) => ({ ...a })));
    setStatusMsg(null);
  }

  function toggleDraftDay(idx: number, day: number) {
    setDraftActivities((prev) =>
      prev.map((act, i) => {
        if (i !== idx) return act;
        const exists = act.weekdays.includes(day);
        const nextDays = exists
          ? act.weekdays.filter((d) => d !== day)
          : [...act.weekdays, day];
        return { ...act, weekdays: nextDays.length > 0 ? nextDays : [day] };
      })
    );
  }

  async function confirmDraftRoutine() {
    if (draftActivities.length === 0) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/schedule-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activities: draftActivities.map((a) => ({ ...a, timezone })),
        }),
      });
      if (res.ok) {
        setSelectedSlug(null);
        setDraftActivities([]);
        setStatusMsg("Routine confirmed and scheduled for the next 14 days.");
        await refreshTemplates();
      }
    } finally {
      setSaving(false);
    }
  }

  async function addCustomRoutine(e: React.FormEvent) {
    e.preventDefault();
    if (!customTitle.trim() || customDays.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/schedule-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activities: [
            {
              title: customTitle.trim(),
              domain: "general",
              category: "routine",
              weekdays: customDays,
              local_start_time: customStart,
              local_end_time: customEnd,
              timezone,
            },
          ],
        }),
      });
      if (res.ok) {
        setCustomTitle("");
        setStatusMsg("Custom recurring routine saved.");
        await refreshTemplates();
      }
    } finally {
      setSaving(false);
    }
  }

  async function togglePause(tpl: ScheduleTemplateRecord) {
    const res = await fetch(`/api/schedule-templates/${tpl.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_paused: !tpl.is_paused }),
    });
    if (res.ok) await refreshTemplates();
  }

  async function skipTodayOccurrence(tpl: ScheduleTemplateRecord) {
    const todayKey = new Date().toISOString().slice(0, 10);
    const res = await fetch(`/api/schedule-templates/${tpl.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        occurrence_key: todayKey,
        action: "skip",
      }),
    });
    if (res.ok) {
      setStatusMsg(`Skipped today's (${todayKey}) occurrence of "${tpl.title}" without changing future occurrences.`);
      await refreshTemplates();
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Routines &amp; Starter Templates</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Starter templates are flexible suggestions—nothing is saved until you review and confirm ({timezone}).
        </p>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl bg-[var(--success-bg)] text-[var(--success-fg)] p-3.5 text-sm font-medium">
          {statusMsg}
        </div>
      )}

      {/* Starter Catalog */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Starter Lifestyle Templates</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectCatalogItem(item)}
              className={`text-left rounded-2xl border p-5 space-y-2 transition ${
                selectedSlug === item.slug
                  ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] ring-2 ring-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                {item.audience_label}
              </span>
              <h3 className="font-bold text-base">{item.title}</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.description}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Preview Before Save (AC-12) */}
      {draftActivities.length > 0 && (
        <section className="rounded-2xl border border-[var(--accent-primary)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Preview &amp; Customize Before Saving</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Adjust days or times below. No tasks or schedule entries exist until you confirm.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftActivities([]);
                setSelectedSlug(null);
              }}
              className="text-xs text-[var(--text-muted)] hover:underline"
            >
              Discard Preview
            </button>
          </div>

          <ul className="space-y-3">
            {draftActivities.map((act, idx) => (
              <li
                key={`${act.title}-${idx}`}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{act.title}</span>
                  <DomainBadge domain={act.domain} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {WEEKDAY_LABELS.map((lbl, dayNum) => {
                    const active = act.weekdays.includes(dayNum);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleDraftDay(idx, dayNum)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium min-h-[32px] ${
                          active
                            ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                            : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                  <input
                    aria-label={`${act.title} start time`}
                    type="time"
                    value={act.local_start_time}
                    onChange={(e) =>
                      setDraftActivities((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, local_start_time: e.target.value } : p))
                      )
                    }
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                  />
                  <input
                    aria-label={`${act.title} end time`}
                    type="time"
                    value={act.local_end_time}
                    onChange={(e) =>
                      setDraftActivities((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, local_end_time: e.target.value } : p))
                      )
                    }
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={confirmDraftRoutine}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>Confirm &amp; Activate Routine</span>
            </button>
          </div>
        </section>
      )}

      {/* Custom Routine Quick Add */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="text-base font-semibold">Create Custom Recurring Activity</h2>
        <form onSubmit={addCustomRoutine} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="e.g., Badminton Practice"
              className="sm:col-span-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <input
              aria-label="Start time"
              type="time"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <input
              aria-label="End time"
              type="time"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_LABELS.map((lbl, dayNum) => {
                const active = customDays.includes(dayNum);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setCustomDays((prev) =>
                        prev.includes(dayNum)
                          ? prev.filter((d) => d !== dayNum)
                          : [...prev, dayNum]
                      )
                    }
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[34px] ${
                      active
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                        : "bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Recurring Routine</span>
            </button>
          </div>
        </form>
      </section>

      {/* Active Durable Templates */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Your Durable Routine Templates</h2>
        {templates.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No recurring templates active yet. Select a starter template or add a custom routine above.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {templates.map((tpl) => (
              <li
                key={tpl.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Repeat className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span className="font-semibold text-sm">{tpl.title}</span>
                    <DomainBadge domain={tpl.domain} />
                    {tpl.is_paused && (
                      <span className="text-xs rounded-md bg-[var(--warning-bg)] text-[var(--warning-fg)] px-2 py-0.5 font-medium">
                        Paused
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {tpl.local_start_time.slice(0, 5)} – {tpl.local_end_time.slice(0, 5)} ({tpl.timezone}) ·{" "}
                    {tpl.weekdays.map((d) => WEEKDAY_LABELS[d]).join(", ") || "Daily"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => skipTodayOccurrence(tpl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] min-h-[36px]"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>Skip Today</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePause(tpl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] min-h-[36px]"
                  >
                    {tpl.is_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span>{tpl.is_paused ? "Resume" : "Pause"}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
