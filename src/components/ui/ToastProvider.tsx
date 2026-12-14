"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, WifiOff, X } from "lucide-react";

export interface ToastItem {
  id: string;
  message: string;
  tone?: "success" | "info" | "error";
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), toast.onUndo ? 6000 : 3500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {offline && (
        <div
          role="status"
          className="bg-[var(--warning-bg)] text-[var(--warning-fg)] border-b border-[var(--warning-fg)]/20 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2"
        >
          <WifiOff className="h-4 w-4" aria-hidden="true" />
          <span>You are currently offline. Changes will fail to sync until connection returns.</span>
        </div>
      )}

      {children}

      <div
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-3.5 shadow-lg flex items-center justify-between gap-3 text-sm"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  t.tone === "error"
                    ? "text-[var(--danger-fg)]"
                    : "text-[var(--success-fg)]"
                }`}
                aria-hidden="true"
              />
              <span className="truncate font-medium">{t.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {t.onUndo && (
                <button
                  type="button"
                  onClick={async () => {
                    await t.onUndo?.();
                    dismiss(t.id);
                  }}
                  className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary-contrast)]"
                >
                  {t.undoLabel ?? "Undo"}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(t.id)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
