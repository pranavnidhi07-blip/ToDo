"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MotionConfig, motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Repeat,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  X,
} from "lucide-react";
import { ToastProvider } from "@/components/ui/ToastProvider";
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
  reducedMotion = false,
  highContrast = false,
  unreadRemindersCount = 0,
}: {
  children: React.ReactNode;
  initialMode: DisplayMode;
  initialProfile: VisualProfile;
  displayName: string;
  isAdmin?: boolean;
  reducedMotion?: boolean;
  highContrast?: boolean;
  unreadRemindersCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mode, setMode] = useState<DisplayMode>(initialMode);
  const [toggling, setToggling] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [todayLabel, setTodayLabel] = useState("");

  const navItems = isAdmin
    ? [...CORE_NAV_ITEMS, { href: "/admin", label: "Admin", icon: Shield }]
    : CORE_NAV_ITEMS;

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    document.documentElement.setAttribute("data-mode", mode);
    document.documentElement.setAttribute("data-profile", initialProfile);
    document.documentElement.setAttribute("data-reduced-motion", String(reducedMotion));
    document.documentElement.setAttribute("data-high-contrast", String(highContrast));
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch(() => {
        // SW registration failure should never block core app rendering
      });
    }
  }, [mode, initialProfile, reducedMotion, highContrast]);

  useEffect(() => {
    setTodayLabel(
      new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(new Date())
    );
  }, []);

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
    window.location.assign("/login");
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/tasks?q=${encodeURIComponent(q)}`);
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <ToastProvider>
        <div className="min-h-screen flex flex-col lg:flex-row relative overflow-x-hidden">
          {/* Restrained Ambient Glow Layer (Sec 17) */}
          <div
            aria-hidden="true"
            className="ambient-orb pointer-events-none fixed -top-28 right-10 h-72 w-72 rounded-full bg-[var(--accent-primary)]/10 blur-3xl z-0"
          />

          {/* Collapsible Desktop Sidebar (Sec 5.1) */}
          <aside
            className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 z-20 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md transition-all duration-300 ${
              collapsed ? "lg:w-20" : "lg:w-64"
            }`}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-subtle)]">
              <Link
                href="/dashboard"
                className="flex items-center gap-2.5 font-bold text-lg overflow-hidden"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] shadow-xs">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                {!collapsed && <span className="truncate">ToDo</span>}
              </Link>
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
              >
                {collapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
            </div>

            <nav
              aria-label="Workspace navigation"
              className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={`flex items-center rounded-xl px-3 py-2.5 text-sm font-medium transition duration-150 ${
                      collapsed ? "justify-center" : "gap-3"
                    } ${
                      active
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] shadow-xs"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
              {!collapsed && (
                <div className="px-1 text-xs text-[var(--text-muted)] truncate">
                  Signed in as{" "}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {displayName || "User"}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign Out"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] transition min-h-[40px]"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span>Sign Out</span>}
              </button>
            </div>
          </aside>

          {/* Main Area (Smoothly resizes when sidebar collapses) */}
          <div
            className={`flex-1 flex flex-col min-w-0 relative z-10 transition-all duration-300 ${
              collapsed ? "lg:pl-20" : "lg:pl-64"
            }`}
          >
            {/* Top Navigation Bar (Desktop + Mobile, Sec 5.1) */}
            <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => setDrawerOpen(true)}
                  className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)]"
                >
                  <Menu className="h-5 w-5" />
                </button>

                <form onSubmit={handleSearchSubmit} className="relative max-w-sm w-full hidden sm:block">
                  <Search
                    className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    aria-label="Search tasks and activities"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tasks... (Enter)"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 py-2 text-xs min-h-[38px]"
                  />
                </form>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {todayLabel && (
                  <span className="hidden md:inline-block text-xs font-medium text-[var(--text-muted)] px-2">
                    {todayLabel}
                  </span>
                )}

                {/* Quick Add Menu */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen((v) => !v)}
                    aria-expanded={quickAddOpen}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 active:scale-[0.98] transition min-h-[38px]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Quick Add</span>
                  </button>
                  {quickAddOpen && (
                    <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-lg z-30">
                      {[
                        { href: "/tasks?new=1", label: "New Task" },
                        { href: "/calendar?new=1", label: "Schedule Session" },
                        { href: "/academic", label: "New Subject" },
                        { href: "/reminders", label: "New Reminder" },
                      ].map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setQuickAddOpen(false)}
                          className="block rounded-xl px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Notification Bell */}
                <Link
                  href="/reminders"
                  aria-label={`Reminders (${unreadRemindersCount} pending)`}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadRemindersCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[var(--danger-fg)] text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadRemindersCount > 9 ? "9+" : unreadRemindersCount}
                    </span>
                  )}
                </Link>

                {/* Instant Day/Night Switch */}
                <button
                  type="button"
                  onClick={toggleDisplayMode}
                  aria-label={`Switch to ${mode === "day" ? "Night" : "Day"} mode`}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
                >
                  {mode === "day" ? (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>

                {/* Profile Menu */}
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Open profile menu"
                    aria-expanded={profileMenuOpen}
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:opacity-90 transition"
                  >
                    <User className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {profileMenuOpen && (
                    <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-lg z-30">
                      <div className="px-3 py-2 text-xs font-semibold truncate border-b border-[var(--border-subtle)]">
                        {displayName || "User"}
                      </div>
                      <Link
                        href="/settings"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                      >
                        Settings &amp; Preferences
                      </Link>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left rounded-xl px-3 py-2 text-xs font-medium text-[var(--danger-fg)] hover:bg-[var(--danger-bg)]"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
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
                  <nav
                    aria-label="Mobile drawer navigation"
                    className="flex-1 py-3 space-y-1 overflow-y-auto"
                  >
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

            {/* Main Page Content with subtle fade+slide page transition (250ms, Sec 17.1) */}
            <main className="flex-1 pb-20 lg:pb-8">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8"
              >
                {children}
              </motion.div>
            </main>
          </div>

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
      </ToastProvider>
    </MotionConfig>
  );
}
