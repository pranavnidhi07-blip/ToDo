"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlarmClock, BellRing, CheckCircle2, Cloud, Hourglass, ListTodo, TriangleAlert, Flower2, Gem, Heart, Moon, Rocket, Shield, Sparkles, Star, Zap } from "lucide-react";

export type Gender = "male" | "female";
const EVT = "todo-gender";
const read = (): Gender | null => {
  try { const g = localStorage.getItem("todo_gender"); return g === "male" || g === "female" ? g : null; } catch { return null; }
};
function useGender() {
  const [g, setG] = useState<Gender | null>(null);
  useEffect(() => {
    const sync = () => {
      const v = read();
      setG(v);
      if (v) document.documentElement.dataset.gender = v;
    };
    sync();
    window.addEventListener(EVT, sync);
    return () => window.removeEventListener(EVT, sync);
  }, []);
  return g;
}

export function Scene() {
  const g = useGender();
  const icons = g === "female" ? [Flower2, Heart, Sparkles, Gem] : g === "male" ? [Rocket, Zap, Shield, Star] : [Sparkles, Star, Moon, Cloud];
  return (
    <div aria-hidden="true" className="scene" key={g ?? "none"}>
      <i /><i /><i />
      {Array.from({ length: 16 }, (_, n) => {
        const Icon = icons[n % 4]!;
        return <Icon key={n} size={14 + ((n * 7) % 22)} style={{ left: `${(n * 61) % 100}%`, animationDelay: `${-n * 1.7}s`, animationDuration: `${14 + (n % 5) * 3}s` }} />;
      })}
    </div>
  );
}

export function GenderSync({ gender }: { gender: string }) {
  useEffect(() => {
    if (gender !== "male" && gender !== "female") return;
    try { localStorage.setItem("todo_gender", gender); } catch {}
    window.dispatchEvent(new Event(EVT));
  }, [gender]);
  return null;
}

interface Due { id: string; title: string; status: string; fire_at: string; snoozed_until?: string | null }

export function AlarmCenter() {
  const [alarm, setAlarm] = useState<Due | null>(null);
  const [perm, setPerm] = useState<string>("unsupported");
  const audio = useRef<AudioContext | null>(null);
  const list = useRef<Due[]>([]);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if ("Notification" in window) setPerm(Notification.permission);
    const unlock = () => { audio.current ??= new AudioContext(); void audio.current.resume(); };
    window.addEventListener("pointerdown", unlock);
    const load = async () => {
      try {
        const res = await fetch("/api/reminders", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        list.current = json.data?.reminders ?? json.reminders ?? [];
      } catch {}
    };
    const check = () => {
      const now = Date.now();
      for (const r of list.current) {
        if (r.status === "dismissed" || r.status === "cancelled") continue;
        const at = r.status === "snoozed" && r.snoozed_until ? r.snoozed_until : r.fire_at;
        const age = now - Date.parse(at);
        const key = `${r.id}@${Date.parse(at)}`;
        if (age < 0 || age > 600000 || seen.current.has(key)) continue;
        seen.current.add(key);
        setAlarm(r);
        if ("Notification" in window && Notification.permission === "granted") {
          navigator.serviceWorker?.getRegistration().then((reg) => {
            if (reg) return reg.showNotification(r.title, { body: "Reminder is due now", icon: "/icons/icon-192.svg", tag: key });
            new Notification(r.title, { body: "Reminder is due now", tag: key });
          }).catch(() => {});
        }
        break;
      }
    };
    void load().then(check);
    const a = window.setInterval(load, 15000);
    const b = window.setInterval(check, 1000);
    return () => { clearInterval(a); clearInterval(b); window.removeEventListener("pointerdown", unlock); };
  }, []);

  useEffect(() => {
    if (!alarm) return;
    const ring = () => {
      const ctx = audio.current;
      navigator.vibrate?.([300, 100, 300]);
      if (!ctx) return;
      [880, 1175, 880, 1175].forEach((f, n) => {
        const o = ctx.createOscillator(), v = ctx.createGain(), t = ctx.currentTime + n * 0.22;
        o.frequency.value = f;
        v.gain.setValueAtTime(0.25, t);
        v.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        o.connect(v).connect(ctx.destination);
        o.start(t); o.stop(t + 0.2);
      });
    };
    ring();
    const id = window.setInterval(ring, 1500);
    return () => clearInterval(id);
  }, [alarm]);

  const act = useCallback(async (snooze: boolean) => {
    if (!alarm) return;
    setAlarm(null);
    const body = snooze
      ? { status: "snoozed", snoozed_until: new Date(Date.now() + 300000).toISOString() }
      : { status: "dismissed" };
    const res = await fetch(`/api/reminders/${alarm.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (res?.ok) list.current = list.current.map((r) => (r.id === alarm.id ? { ...r, ...body } : r));
    else window.alert("Could not save. Check your connection and update it on the Reminders page.");
  }, [alarm]);

  return (
    <>
      {perm === "default" && (
        <button type="button" className="alert-pill" onClick={async () => setPerm(await Notification.requestPermission())}>
          <BellRing className="h-4 w-4" /> Turn on alerts
        </button>
      )}
      {alarm && (
        <div role="alertdialog" aria-modal="true" aria-label={alarm.title} className="alarm">
          <div className="alarm-card">
            <AlarmClock className="alarm-bell" />
            <h2 className="text-xl font-bold">{alarm.title}</h2>
            <div className="flex gap-3">
              <button type="button" className="alarm-alt" onClick={() => act(true)}>Snooze 5 minutes</button>
              <button type="button" className="alarm-stop" autoFocus onClick={() => act(false)}>Stop alarm</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function StatIcon({ label }: { label: string }) {
  const Icon = label.startsWith("Pending") ? ListTodo : label === "Completed" ? CheckCircle2 : label === "Overdue" ? TriangleAlert : Hourglass;
  return <Icon className="h-6 w-6" aria-hidden="true" />;
}

export function HeroGreeting({ name, done, pending }: { name: string; timezone: string; done: number; pending: number }) {
  const pct = done + pending ? Math.round((done / (done + pending)) * 100) : 0;
  return (
    <div className="flex items-center gap-5">
      <div className="ring" style={{ background: `conic-gradient(#fff ${pct}%, rgba(255,255,255,.25) 0)` }} role="img" aria-label={`${pct}% of tasks done`}><span>{pct}%</span></div>
      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Welcome back, {name}</h1>
    </div>
  );
}
