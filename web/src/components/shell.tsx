"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, Bell, CalendarDays, FolderKanban, LayoutDashboard, KanbanSquare, Search, Settings, Trophy, Users,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { ME, users } from "@/lib/seed";
import { levelFor, timeAgo, xpFor } from "@/lib/selectors";
import { Avatar, cn } from "./ui";
import { TaskDrawer } from "./task-drawer";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/board", label: "Board", icon: KanbanSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/teams", label: "Teams", icon: Users },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/achievements", label: "Achievements", icon: Trophy },
  { href: "/settings", label: "Settings", icon: Settings },
];
const MOBILE_NAV = [NAV[0], NAV[2], NAV[1], NAV[3], NAV[6]];

function useHydrated() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.resolve(useStore.persist.rehydrate()).then(() => {
      useStore.getState().seed();
      setReady(true);
    });
  }, []);
  return ready;
}

export function AppShell({ children }: { children: ReactNode }) {
  const ready = useHydrated();
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="flex min-h-dvh bg-[#F6F6FB] text-slate-800">
      {/* Sidebar — desktop & tablet */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-slate-200/70 bg-white px-4 py-6 md:flex">
        <Link href="/" className="mb-8 flex items-center gap-2 px-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-bold text-white shadow-md shadow-indigo-500/30">
            P
          </span>
          <span className="text-[15px] font-bold tracking-tight">Project Hub</span>
        </Link>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
                isActive(href) ? "bg-indigo-500 font-medium text-white shadow-md shadow-indigo-500/25" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800",
              )}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        {ready && <XpCard />}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar ready={ready} />
        <main className="flex-1 px-4 pb-28 pt-4 md:px-8 md:pb-10">{ready ? children : <Skeleton />}</main>
      </div>

      {/* Bottom navigation — mobile */}
      <nav className="fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-2xl border border-slate-200/70 bg-white/95 px-2 py-2 shadow-lg backdrop-blur md:hidden">
        {MOBILE_NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn("flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px]", isActive(href) ? "text-indigo-600" : "text-slate-400")}
          >
            <Icon size={20} />
            {label}
          </Link>
        ))}
      </nav>

      {ready && (
        <>
          <TaskDrawer />
          <Toast />
          <Celebration />
        </>
      )}
    </div>
  );
}

function XpCard() {
  const rewards = useStore((s) => s.rewards);
  const enabled = useStore((s) => s.gamificationEnabled);
  if (!enabled) return null;
  const xp = xpFor(ME, rewards);
  const lv = levelFor(xp);
  return (
    <Link href="/achievements" className="mt-auto rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 p-4 text-white shadow-lg shadow-indigo-500/25">
      <p className="text-xs opacity-80">Your level</p>
      <p className="text-lg font-semibold">{lv.level}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
        <div className="h-full rounded-full bg-white" style={{ width: `${lv.pct}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] opacity-80">{xp} XP{lv.nextAt ? ` · ${lv.nextAt - xp} to ${lv.next}` : ""}</p>
    </Link>
  );
}

function TopBar({ ready }: { ready: boolean }) {
  const me = users.find((u) => u.id === ME)!;
  const [q, setQ] = useState("");
  const tasks = useStore((s) => s.tasks);
  const openTask = useStore((s) => s.openTask);
  const results = q.trim() ? tasks.filter((t) => t.title.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];

  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200/60 bg-[#F6F6FB]/85 px-4 py-3 backdrop-blur md:px-8">
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-bold text-white md:hidden">P</span>
      <div className="relative max-w-md flex-1">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tasks…"
          aria-label="Search tasks"
          className="w-full rounded-xl border border-slate-200/70 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
        />
        {results.length > 0 && (
          <div className="absolute left-0 right-0 top-11 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {results.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  openTask(t.id);
                  setQ("");
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
              >
                {t.title}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {ready && <Notifications />}
        <div className="hidden items-center gap-2 rounded-xl bg-white py-1 pl-1 pr-3 sm:flex">
          <Avatar userId={me.id} size={30} ring={false} />
          <div className="leading-tight">
            <p className="text-[13px] font-medium">{me.name}</p>
            <p className="text-[11px] text-slate-400">{me.role}</p>
          </div>
        </div>
      </div>
    </header>
  );
}

function Notifications() {
  const notifications = useStore((s) => s.notifications);
  const markAllRead = useStore((s) => s.markAllRead);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        aria-label="Notifications"
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-500 hover:text-slate-800"
      >
        <Bell size={18} />
        {unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
      </button>
      {open && (
        <div className="animate-pop absolute right-0 top-12 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-sm font-semibold">Notifications</p>
            <button onClick={markAllRead} className="text-xs text-indigo-600 hover:underline">
              Mark all read
            </button>
          </div>
          {notifications.map((n) => (
            <div key={n.id} className={cn("rounded-xl px-3 py-2.5", !n.read && "bg-indigo-50/60")}>
              <p className="text-[13px] font-medium">{n.title}</p>
              <p className="text-xs text-slate-500">{n.body}</p>
              <p className="mt-1 text-[11px] text-slate-400">{timeAgo(n.createdAt)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Toast() {
  const toast = useStore((s) => s.toast);
  const showToast = useStore((s) => s.showToast);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => showToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast, showToast]);
  if (!toast) return null;
  return (
    <div className="animate-pop fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl md:bottom-8">
      ✨ {toast}
    </div>
  );
}

function Celebration() {
  const celebrate = useStore((s) => s.celebrate);
  const dismiss = useStore((s) => s.dismissCelebration);
  if (!celebrate) return null;
  const confetti = ["🎉", "✨", "🎊", "⭐", "💜", "🏆"];
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/30 backdrop-blur-sm" onClick={dismiss}>
      {Array.from({ length: 24 }).map((_, i) => (
        <span
          key={i}
          className="confetti pointer-events-none absolute text-2xl"
          style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.12}s` }}
        >
          {confetti[i % confetti.length]}
        </span>
      ))}
      <div className="animate-pop rounded-3xl bg-white px-10 py-8 text-center shadow-2xl">
        <div className="text-5xl">🏆</div>
        <p className="mt-3 text-lg font-semibold">Team goal reached!</p>
        <p className="mt-1 text-sm text-slate-500">“{celebrate}” — the whole team earned the Goal Crushers badge.</p>
        <button onClick={dismiss} className="mt-5 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white">
          Celebrate 🎉
        </button>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-64 rounded-lg bg-slate-200/70" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-200/60" />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-slate-200/50" />
    </div>
  );
}
