"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BellRing, CalendarDays, CheckCircle2, ListTodo, Trash2 } from "lucide-react";
import { ClockTimePicker, DateTimePicker } from "@/components/ui/DateTimePicker";
import { MonthCalendar } from "@/components/premium/MonthCalendar";
import { addEarlyReminders, EarlyPicker } from "@/components/premium/early";
import { HeroGreeting } from "@/components/premium/Premium";

interface Task { id: string; title: string; status: string; due_at: string | null }
interface Reminder { id: string; title: string; status: string; fire_at: string }
interface Entry { id: string; title: string; starts_at: string; ends_at: string }

async function api(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error?.message ?? "Something went wrong. Please try again.");
  return json?.data ?? json;
}

function Reveal({ children, title, icon }: { children: ReactNode; title: string; icon: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); o.disconnect(); } }, { threshold: 0.08 });
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return (
    <section ref={ref} className={`panel reveal ${seen ? "in" : ""}`}>
      <h2>{icon}{title}</h2>
      {children}
    </section>
  );
}

export function TodayBoard({ name, weekOnly = false }: { name: string; weekOnly?: boolean }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);
  const [kind, setKind] = useState<"task" | "reminder">("task");
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [early, setEarly] = useState<number[]>([]);
  const [week, setWeek] = useState(0);
  const [slot, setSlot] = useState({ day: new Date().getDay(), from: "18:00", to: "20:00", title: "", repeat: false });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const from = new Date(Date.now() - 365 * 86400000).toISOString();
      const to = new Date(Date.now() + 730 * 86400000).toISOString();
      const [t, r, s] = await Promise.all([api("/api/tasks?page_size=100"), api("/api/reminders"), api(`/api/schedule-entries?include_past=true&start=${from}&end=${to}`)]);
      setTasks(t.items); setReminders(r.reminders); setEntries(s.items);
    } catch (e) { setError((e as Error).message); }
    setReady(true);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await work(); await load(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const at = when ? new Date(when).toISOString() : null;
      if (kind === "task") await api("/api/tasks", "POST", { domain: "general", title, category: "general", due_at: at });
      else await api("/api/reminders", "POST", { domain: "general", title, fire_at: at });
      if (when) await addEarlyReminders(title, new Date(when), early);
      setEarly([]);
      setTitle(""); setWhen("");
    });
  };

  const now = new Date();
  const days = Array.from({ length: 7 }, (_, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() + week * 7 + n));
  const addSlot = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      for (let w = 0; w < (slot.repeat ? 4 : 1); w++) {
        const at = (time: string) => {
          const d = new Date(days[slot.day]!); d.setDate(d.getDate() + w * 7);
          const [h = 0, m = 0] = time.split(":").map(Number); d.setHours(h, m);
          return d.toISOString();
        };
        await api("/api/schedule-entries", "POST", { domain: "academic", kind: "study", title: slot.title, starts_at: at(slot.from), ends_at: at(slot.to), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        await addEarlyReminders(slot.title, new Date(at(slot.from)), early);
      }
      setEarly([]);
      setSlot({ ...slot, title: "" });
    });
  };

  const open = tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled");
  const live = reminders.filter((r) => r.status !== "dismissed" && r.status !== "cancelled").sort((a, b) => a.fire_at.localeCompare(b.fire_at));
  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const events = [...entries, ...live.map((r) => ({ id: r.id, title: `🔔 ${r.title}`, starts_at: r.fire_at })), ...open.filter((t) => t.due_at).map((t) => ({ id: t.id, title: `✅ ${t.title}`, starts_at: t.due_at! }))];

  const row = (id: string, label: string, at: string | null, finish: () => Promise<unknown>) => (
    <li key={id} className="row">
      <button type="button" aria-label={`Mark ${label} done`} disabled={busy} onClick={(e) => { e.currentTarget.closest("li")?.classList.add("gone"); void run(async () => { await finish(); setDone((n) => n + 1); }); }}><CheckCircle2 /></button>
      <span>{label}<small>{at ? new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "No date"}</small></span>
    </li>
  );

  return (
    <div className="board">
      {!weekOnly && (
        <div className="hero rounded-2xl p-6"><HeroGreeting name={name} timezone="" done={done} pending={open.length} /></div>
      )}
      {error && <p role="alert" className="board-error">{error}</p>}
      {!weekOnly && (
        <>
          <form onSubmit={add} className="panel quick">
            {(["task", "reminder"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>+ {k === "task" ? "Task" : "Reminder"}</button>)}
            <input required aria-label="Title" placeholder={kind === "task" ? "What do you need to do?" : "Meeting, event, anything…"} value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="quick-when"><DateTimePicker value={when} onChange={setWhen} required={kind === "reminder"} /></div>
            <EarlyPicker value={early} onChange={setEarly} />
            <button type="submit" className="go" disabled={busy}>Add</button>
          </form>
          <div className="board-two">
            <Reveal title="To do" icon={<ListTodo />}>
              <ul>{open.map((t) => row(t.id, t.title, t.due_at, () => api(`/api/tasks/${t.id}`, "PATCH", { status: "completed" })))}</ul>
              {ready && !open.length && <p>All clear. Add your next task above.</p>}
            </Reveal>
            <Reveal title="Reminders" icon={<BellRing />}>
              <ul>{live.map((r) => row(r.id, r.title, r.fire_at, () => api(`/api/reminders/${r.id}`, "PATCH", { status: "dismissed" })))}</ul>
              {ready && !live.length && <p>No reminders yet.</p>}
            </Reveal>
          </div>
        </>
      )}
      <Reveal title="Weekly timetable" icon={<CalendarDays />}>
        <div className="week-nav">
          <button type="button" onClick={() => setWeek(week - 1)}>‹ Previous</button>
          <b>{days[0]!.toLocaleDateString([], { day: "numeric", month: "short" })} – {days[6]!.toLocaleDateString([], { day: "numeric", month: "short" })}</b>
          <button type="button" onClick={() => setWeek(week + 1)}>Next ›</button>
        </div>
        <div className="week">
          {days.map((d) => (
            <div key={d.getDay()} className={d.toDateString() === now.toDateString() ? "today" : ""}>
              <b>{d.toLocaleDateString("en", { weekday: "short" })} {d.getDate()}</b>
              {entries.filter((x) => new Date(x.starts_at).toDateString() === d.toDateString()).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((x) => (
                <article key={x.id}>
                  <span>{x.title}<small>{time(x.starts_at)} – {time(x.ends_at)}</small></span>
                  <button type="button" aria-label={`Delete ${x.title}`} onClick={() => void run(() => api(`/api/schedule-entries/${x.id}`, "DELETE"))}><Trash2 size={14} /></button>
                </article>
              ))}
            </div>
          ))}
        </div>
        <form onSubmit={addSlot} className="quick">
          <select aria-label="Day" value={slot.day} onChange={(e) => setSlot({ ...slot, day: Number(e.target.value) })}>{days.map((d) => <option key={d.getDay()} value={d.getDay()}>{d.toLocaleDateString("en", { weekday: "long" })}</option>)}</select>
          <ClockTimePicker label="From" required value={slot.from} onChange={(from) => setSlot((s) => ({ ...s, from }))} />
          <ClockTimePicker label="To" required value={slot.to} onChange={(to) => setSlot((s) => ({ ...s, to }))} />
          <input required aria-label="Subject" placeholder="Subject, e.g. Maths" value={slot.title} onChange={(e) => setSlot({ ...slot, title: e.target.value })} />
          <label><input type="checkbox" checked={slot.repeat} onChange={(e) => setSlot({ ...slot, repeat: e.target.checked })} /> Repeat for 4 weeks</label>
          <EarlyPicker value={early} onChange={setEarly} />
          <button type="submit" className="go" disabled={busy}>Add to timetable</button>
        </form>
      </Reveal>
      {!weekOnly && ready && <MonthCalendar items={events} />}
    </div>
  );
}
