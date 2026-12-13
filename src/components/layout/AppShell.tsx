"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Compass,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Repeat,
  Settings,
  Shield,
  Sun,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DisplayMode, VisualProfile } from "@/types/domain";

const CORE_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/academic", label: "Academic", icon: GraduationCap },
  { href: "/exams", label: "Exam Planner", icon: BookOpenCheck },
  { href: "/general", label: "General", icon: Compass },
  { href: "/timetable", label: "Timetable", icon: CalendarClock },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/routines", label: "Routines", icon: Repeat },
  { href: "/reminders", label: "Reminders", icon: Bell },
  { href: "/history", label: "History", icon: History },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  children,
  initialMode,
  initialProfile,
  displayName,
  isAdmin = false,
}: {
  children: React.ReactNode;
  initialMode: DisplayMode;
  initialProfile: VisualProfile;
  displayName: string;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mode, setMode] = useState<DisplayMode>(initialMode);
  const [toggling, setToggling] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = isAdmin
    ? [...CORE_NAV_ITEMS, { href: "/admin", label: "Admin", icon: Shield }]
    : CORE_NAV_ITEMS;

  useEffect(() => {
    document.documentElement.setAttribute("data-mode", mode);
    document.documentElement.setAttribute("data-profile", initialProfile);
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch(() => {
        // SW registration failure should never block core app rendering
      });
    }
  }, [mode, initialProfile]);

  async function toggleDisplayMode() {
    if (toggling) return;
    const nextMode: DisplayMode = mode === "day" ? "night" : "day";
    setMode(nextMode);
    setToggling(true);
    try {
      await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_mode: nextMode }),
      });
    } finally {
      setToggling(false);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <Link href="/dashboard" className="flex items-center gap-2.5 font-bold text-lg">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>ToDo</span>
          </Link>
          <button
            type="button"
            onClick={toggleDisplayMode}
            aria-label={`Switch to ${mode === "day" ? "Night" : "Day"} mode`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
          >
            {mode === "day" ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] shadow-xs"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] space-y-3">
          <div className="text-xs text-[var(--text-muted)] truncate">
            Signed in as{" "}
            <span className="font-semibold text-[var(--text-primary)]">{displayName || "User"}</span>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] transition"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-20 h-14 px-4 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/dashboard" className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>ToDo</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleDisplayMode}
            aria-label={`Switch to ${mode === "day" ? "Night" : "Day"} mode`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)]"
          >
            {mode === "day" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign Out"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--bg-surface)] h-full flex flex-col border-r border-[var(--border-subtle)] p-4">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
              <span className="font-bold text-lg">ToDo Menu</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile drawer navigation" className="flex-1 py-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium min-h-[44px] ${
                      active
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]"
                        : "hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md grid grid-cols-5 h-16"
      >
        {[
          { href: "/dashboard", label: "Home", icon: LayoutDashboard },
          { href: "/tasks", label: "Tasks", icon: CheckSquare },
          { href: "/timetable", label: "Timetable", icon: CalendarClock },
          { href: "/academic", label: "Academic", icon: GraduationCap },
          { href: "/settings", label: "Settings", icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium min-h-[44px] ${
                active ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
