"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function splitDateTime(val: string): { date: string; time: string } {
  if (!val) return { date: "", time: "" };
  const [d = "", t = ""] = val.split("T");
  return { date: d.slice(0, 10), time: t.slice(0, 5) };
}

function getTodayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/**
 * Interactive Calendar Date Picker with synced manual YYYY-MM-DD entry.
 */
export function CalendarDatePicker({
  id,
  label,
  value,
  onChange,
  required = false,
  className = "",
}: {
  id?: string;
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (nextDate: string) => void;
  required?: boolean;
  className?: string;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsedDate = useMemo(() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) {
      return {
        year: Number(match[1]),
        month: Number(match[2]) - 1,
        day: Number(match[3]),
      };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  }, [value]);

  const [viewYear, setViewYear] = useState(parsedDate.year);
  const [viewMonth, setViewMonth] = useState(parsedDate.month);

  useEffect(() => {
    setViewYear(parsedDate.year);
    setViewMonth(parsedDate.month);
  }, [parsedDate.year, parsedDate.month]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const arr: Array<{ day: number | null; ymd: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      arr.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push({
        day: d,
        ymd: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`,
      });
    }
    return arr;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium mb-1">
          {label}
        </label>
      )}
      <div className="flex items-center gap-1.5">
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="YYYY-MM-DD"
          pattern="\d{4}-\d{2}-\d{2}"
          className="flex-1 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm min-h-[42px]"
        />
        <button
          type="button"
          aria-label={`Open calendar picker${label ? ` for ${label}` : ""}`}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--accent-primary)] transition"
        >
          <Calendar className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Interactive calendar date picker"
          className="absolute left-0 sm:right-0 sm:left-auto mt-2 z-50 w-72 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xl space-y-3"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--text-muted)]">
            {DAY_HEADERS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((c, idx) =>
              c.day && c.ymd ? (
                <button
                  key={c.ymd}
                  type="button"
                  onClick={() => {
                    onChange(c.ymd!);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-lg text-xs font-medium transition ${
                    value === c.ymd
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] font-bold shadow-xs"
                      : c.ymd === getTodayYmd()
                        ? "border border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                        : "hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {c.day}
                </button>
              ) : (
                <span key={`empty-${idx}`} />
              )
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              onClick={() => {
                onChange(getTodayYmd());
                setOpen(false);
              }}
              className="font-semibold text-[var(--accent-primary)] hover:underline"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--text-muted)] hover:underline"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Interactive Clock-Style Time Picker (12-hour analog dial + AM/PM) with synced manual HH:MM entry.
 */
export function ClockTimePicker({
  id, label, value, onChange, required = false, className = "",
}: {
  id?: string;
  label?: string;
  value: string; // HH:mm (24h)
  onChange: (nextTime: string) => void;
  required?: boolean;
  className?: string;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [h = 9, m = 0] = value ? value.split(":").map(Number) : [];
  const h12 = h % 12 || 12;
  const pm = h >= 12;
  const set = (hour: number, min: number, isPm: boolean) =>
    onChange(`${pad2((hour % 12) + (isPm ? 12 : 0))}:${pad2(min)}`);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div ref={box} className={`relative ${className}`}>
      {label && <label htmlFor={inputId} className="block text-xs font-medium mb-1.5">{label}</label>}
      <button id={inputId} type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="time-trigger">
        <Clock className="h-4 w-4" aria-hidden="true" />
        <span>{value ? `${pad2(h12)}:${pad2(m)} ${pm ? "PM" : "AM"}` : "Pick a time"}</span>
      </button>
      {required && <input tabIndex={-1} aria-hidden="true" required value={value} onChange={() => {}} className="absolute bottom-0 left-1/2 h-px w-px opacity-0" />}
      {open && (
        <div role="dialog" aria-label="Choose a time" className="time-pop">
          <div className="time-head">
            <strong>{pad2(h12)}:{pad2(m)}</strong>
            {[false, true].map((p) => (
              <button key={String(p)} type="button" aria-pressed={pm === p} onClick={() => set(h12, m, p)}>{p ? "PM" : "AM"}</button>
            ))}
          </div>
          <p>Hour</p>
          <div className="time-grid">
            {Array.from({ length: 12 }, (_, n) => n + 1).map((n) => (
              <button key={n} type="button" aria-pressed={!!value && h12 === n} onClick={() => set(n, m, pm)}>{n}</button>
            ))}
          </div>
          <p>Minute</p>
          <div className="time-grid">
            {Array.from({ length: 12 }, (_, n) => n * 5).map((n) => (
              <button key={n} type="button" aria-pressed={!!value && m === n} onClick={() => set(h12, n, pm)}>{pad2(n)}</button>
            ))}
          </div>
          <label className="flex items-center justify-between text-xs">
            Exact minute
            <input type="number" min={0} max={59} value={m} onChange={(e) => set(h12, Math.min(59, Math.max(0, Number(e.target.value))), pm)} className="w-20" />
          </label>
          <button type="button" className="time-done" onClick={() => { if (!value) set(h12, m, pm); setOpen(false); }}>Set time</button>
        </div>
      )}
    </div>
  );
}

/**
 * Combined Date + Time Picker (Calendar + Clock + Manual Entry) outputting "YYYY-MM-DDTHH:mm"
 */
export function DateTimePicker({
  label,
  value,
  onChange,
  required = false,
  className = "",
}: {
  label?: string;
  value: string; // "YYYY-MM-DDTHH:mm" or ""
  onChange: (nextIsoLocal: string) => void;
  required?: boolean;
  className?: string;
}) {
  const { date, time } = splitDateTime(value);

  function handleDateChange(nextDate: string) {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(`${nextDate}T${time || "09:00"}`);
  }

  function handleTimeChange(nextTime: string) {
    const safeDate = date || getTodayYmd();
    onChange(`${safeDate}T${nextTime || "09:00"}`);
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium">{label}</span>
          {value && !required && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="inline-flex items-center gap-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--danger-fg)]"
            >
              <X className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <CalendarDatePicker
          value={date}
          onChange={handleDateChange}
          required={required}
        />
        <ClockTimePicker
          value={time}
          onChange={handleTimeChange}
          required={required}
        />
      </div>
    </div>
  );
}
