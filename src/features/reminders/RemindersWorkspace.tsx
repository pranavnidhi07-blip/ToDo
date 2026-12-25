"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, CheckCircle2, Plus, Smartphone, Trash2 } from "lucide-react";
import { addEarlyReminders, EarlyPicker } from "@/components/premium/early";
import { DateTimePicker } from "@/components/ui/DateTimePicker";
import { DomainBadge } from "@/components/ui/DomainBadges";
import type {
  Domain,
  NotificationSubscriptionRecord,
  ReminderRecord,
} from "@/types/domain";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function RemindersWorkspace({
  initialReminders,
  initialSubscriptions,
  vapidPublicKey,
}: {
  initialReminders: ReminderRecord[];
  initialSubscriptions: NotificationSubscriptionRecord[];
  vapidPublicKey?: string;
}) {
  const router = useRouter();
  const [reminders, setReminders] = useState<ReminderRecord[]>(initialReminders);
  const [subscriptions, setSubscriptions] =
    useState<NotificationSubscriptionRecord[]>(initialSubscriptions);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<Domain>("general");
  const [early, setEarly] = useState<number[]>([]);
  const [fireAtLocal, setFireAtLocal] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
  }, []);

  async function refresh() {
    const res = await fetch("/api/reminders");
    if (res.ok) {
      const json = await res.json();
      setReminders(json.data.reminders ?? []);
      setSubscriptions(json.data.subscriptions ?? []);
    }
    router.refresh();
  }

  async function enablePushNotifications() {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setErrorMsg("This browser does not support Web Push notifications.");
      return;
    }

    if (!vapidPublicKey) {
      setErrorMsg("Server VAPID public key is not configured yet.");
      return;
    }

    const perm = await Notification.requestPermission();
    setPermission(perm);
    if (perm !== "granted") {
      setErrorMsg("Notification permission was denied or dismissed in your browser settings.");
      return;
    }

    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
    });

    const json = sub.toJSON();
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
        device_label: navigator.userAgent.includes("Mobile") ? "Mobile Browser" : "Desktop Browser",
      }),
    });

    if (!res.ok) {
      setErrorMsg("Failed to save push subscription on server.");
      return;
    }

    setStatusMsg("Web Push enabled for this device!");
    await refresh();
  }

  async function sendTestNotification() {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/notifications/test", { method: "POST" });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setErrorMsg(json?.error?.message ?? "Could not trigger test notification.");
      return;
    }
    setStatusMsg("Test reminder queued! Check your Notification Centre and device alerts.");
    await refresh();
  }

  async function createReminder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        domain,
        fire_at: new Date(fireAtLocal).toISOString(),
      }),
    });
    if (!res.ok) {
      setErrorMsg("Could not create reminder.");
      return;
    }

      await addEarlyReminders(title.trim(), new Date(fireAtLocal), early).catch((e: Error) => window.alert(e.message));
    setTitle("");
    setEarly([]);
    setFireAtLocal("");
    await refresh();
  }

  async function updateReminder(id: string, status: "snoozed" | "dismissed") {
    const body =
      status === "snoozed"
        ? { status: "snoozed", snoozed_until: new Date(Date.now() + 15 * 60000).toISOString() }
        : { status: "dismissed" };
    const res = await fetch(`/api/reminders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) await refresh();
  }

  async function removeDevice(subscriptionId: string) {
    const res = await fetch("/api/push/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription_id: subscriptionId }),
    });
    if (res.ok) await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Bell className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Reminders &amp; Notification Centre</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Server-scheduled reminders with durable in-app status and best-effort Web Push delivery.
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

      {/* PWA & Push Setup Checklist (Sec 5.9, 12.1, 12.4) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>PWA &amp; Push Delivery Setup</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Browser permission: <strong className="capitalize">{permission}</strong> · Active devices:{" "}
              {subscriptions.filter((s) => !s.disabled_at).length}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={enablePushNotifications}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
            >
              <BellRing className="h-4 w-4" />
              <span>Enable Notifications</span>
            </button>
            <button
              type="button"
              onClick={sendTestNotification}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] min-h-[44px]"
            >
              <span>Test Notification</span>
            </button>
          </div>
        </div>

        <ul className="text-xs text-[var(--text-muted)] space-y-1 list-disc pl-5">
          <li>
            <strong>Android (Chrome/Edge):</strong> Install via browser menu &ldquo;Add to Home screen&rdquo; or allow notifications directly.
          </li>
          <li>
            <strong>iOS (Safari):</strong> Tap Share &rarr; &ldquo;Add to Home Screen&rdquo;, open the installed ToDo app, then tap &ldquo;Enable Notifications&rdquo;.
          </li>
          <li>
            Delivery is best-effort when your device is offline, powered off, or in OS Focus/Do Not Disturb mode.
          </li>
        </ul>

        {subscriptions.filter((s) => !s.disabled_at).length > 0 && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <p className="text-xs font-semibold">Registered Devices</p>
            <ul className="space-y-1.5">
              {subscriptions
                .filter((s) => !s.disabled_at)
                .map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between text-xs rounded-lg bg-[var(--bg-canvas)] px-3 py-2"
                  >
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success-fg)]" />
                      <span>{sub.device_label}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDevice(sub.id)}
                      className="text-[var(--danger-fg)] hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </section>

      {/* Create Reminder */}
      <form
        onSubmit={createReminder}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid gap-3 sm:grid-cols-4 items-end"
      >
        <div className="sm:col-span-2">
          <label htmlFor="rem-title" className="block text-xs font-medium mb-1">
            Reminder Title
          </label>
          <input
            id="rem-title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Submit lab report before 6 PM"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm min-h-[44px]"
          />
        </div>
        <div className="sm:col-span-2">
          <EarlyPicker value={early} onChange={setEarly} />
          <DateTimePicker
            label="Remind at"
            value={fireAtLocal}
            onChange={setFireAtLocal}
            required
          />
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Domain"
            value={domain}
            onChange={(e) => setDomain(e.target.value as Domain)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-sm min-h-[44px]"
          >
            <option value="general">General</option>
            <option value="academic">Academic</option>
          </select>
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)] min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {/* Reminders List */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Notification Centre</h2>
        {reminders.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No reminders scheduled yet.</p>
        ) : (
          <ul className="space-y-2">
            {reminders.map((rem) => (
              <li
                key={rem.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="font-medium text-sm">{rem.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Scheduled {new Date(rem.fire_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <DomainBadge domain={rem.domain} />
                  <span className="text-xs capitalize rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-medium">
                    {rem.status}
                  </span>
                  {rem.status !== "dismissed" && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateReminder(rem.id, "snoozed")}
                        className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs hover:bg-[var(--bg-elevated)]"
                      >
                        Snooze 15m
                      </button>
                      <button
                        type="button"
                        onClick={() => updateReminder(rem.id, "dismissed")}
                        className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs hover:bg-[var(--bg-elevated)]"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
