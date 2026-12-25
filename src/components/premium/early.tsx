"use client";

export const EARLY = [[10, "10 min"], [15, "15 min"], [30, "30 min"], [60, "1 hour"], [1440, "1 day"]] as const;

export function EarlyPicker({ value, onChange }: { value: number[]; onChange: (next: number[]) => void }) {
  return (
    <fieldset className="early">
      <legend>Remind me before</legend>
      {EARLY.map(([mins, text]) => (
        <button key={mins} type="button" aria-pressed={value.includes(mins)} onClick={() => onChange(value.includes(mins) ? value.filter((v) => v !== mins) : [...value, mins])}>{text}</button>
      ))}
    </fieldset>
  );
}

/** Creates one reminder per chosen lead time. Times already past are skipped. */
export async function addEarlyReminders(title: string, at: Date, minutes: number[]) {
  for (const mins of minutes) {
    const t = new Date(at.getTime() - mins * 60000);
    if (t <= new Date()) continue;
    const label = EARLY.find(([m]) => m === mins)?.[1] ?? `${mins} min`;
    const res = await fetch("/api/reminders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain: "general", title: `In ${label}: ${title}`.slice(0, 200), fire_at: t.toISOString() }) });
    if (!res.ok) throw new Error("Saved, but an early reminder could not be added.");
  }
}
