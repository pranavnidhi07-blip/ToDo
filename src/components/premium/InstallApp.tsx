"use client";
import { useEffect, useState } from "react";

interface InstallEvent extends Event { prompt: () => Promise<void> }

export function InstallApp() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    navigator.serviceWorker?.register("/service-worker.js").catch(() => {});
    const ready = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", ready); window.removeEventListener("appinstalled", done); };
  }, []);
  if (!event) return null;
  return (
    <button type="button" className="install-pill" onClick={async () => { await event.prompt(); setEvent(null); }}>
      ⬇ Install app
    </button>
  );
}
