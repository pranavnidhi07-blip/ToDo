"use client";
import { useState } from "react";

export function MonthCalendar({ items }: { items: { id: string; title: string; starts_at: string }[] }) {
  const [view, setView] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [day, setDay] = useState(() => new Date().toDateString());
  const y = view.getFullYear(), m = view.getMonth();
  const on = (d: Date) => items.filter((e) => new Date(e.starts_at).toDateString() === d.toDateString()).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  return (
    <section className="cal rounded-2xl border p-4 space-y-3" suppressHydrationWarning>
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" aria-label="Previous month" onClick={() => setView(new Date(y, m - 1, 1))}>‹</button>
        <select aria-label="Month" value={m} onChange={(e) => setView(new Date(y, Number(e.target.value), 1))}>
          {Array.from({ length: 12 }, (_, n) => <option key={n} value={n}>{new Date(2000, n).toLocaleString("en", { month: "long" })}</option>)}
        </select>
        <select aria-label="Year" value={y} onChange={(e) => setView(new Date(Number(e.target.value), m, 1))}>
          {Array.from({ length: 21 }, (_, n) => y - 10 + n).map((n) => <option key={n}>{n}</option>)}
        </select>
        <button type="button" aria-label="Next month" onClick={() => setView(new Date(y, m + 1, 1))}>›</button>
      </div>
      <div className="cal-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <b key={d}>{d}</b>)}
        {Array.from({ length: view.getDay() }, (_, n) => <span key={`p${n}`} />)}
        {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, n) => {
          const d = new Date(y, m, n + 1), list = on(d);
          return (
            <button key={n} type="button" aria-pressed={day === d.toDateString()} onClick={() => setDay(d.toDateString())}>
              {n + 1}
              {list.slice(0, 2).map((e) => <small key={e.id}>{e.title}</small>)}
              {list.length > 2 && <small>+{list.length - 2}</small>}
            </button>
          );
        })}
      </div>
      <h2 className="font-semibold">{day}</h2>
      {on(new Date(day)).map((e) => <p key={e.id} className="text-sm">{new Date(e.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · {e.title}</p>)}
      {on(new Date(day)).length === 0 && <p className="text-sm">No events on this day.</p>}
    </section>
  );
}
