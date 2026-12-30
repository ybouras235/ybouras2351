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
    <div className="relative flex min-h-dvh text-slate-800">
      {/* the canvas: a dot grid and four soft colour orbs behind the glass */}
      <div className="canvas" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>

      {/* Sidebar — desktop & tablet: a floating glass panel */}
      <aside className="sticky top-0 z-10 hidden h-dvh w-64 shrink-0 p-3 md:block">
        <div className="glass flex h-full flex-col rounded-[32px] px-3 py-5">
          <Link href="/" className="mb-7 flex items-center gap-2.5 px-2.5">
            <Logo />
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">Project Hub</span>
          </Link>
          <SideNav isActive={isActive} />
          {ready && <XpCard />}
        </div>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <TopBar ready={ready} />
        <main className="flex-1 px-4 pb-32 pt-2 md:px-6 md:pb-10">{ready ? <div className="animate-rise">{children}</div> : <Skeleton />}</main>
      </div>

      {/* Bottom navigation — mobile: a glass tab bar with the active tab on a white pill */}
      <nav className="glass fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-full p-1.5 md:hidden">
        {MOBILE_NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "btn flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[10px] font-medium",
              isActive(href) ? "pill-on text-indigo-600" : "text-slate-500",
            )}
          >
            <Icon size={19} />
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

function Logo() {
  return (
    <span className="jelly grid h-9 w-9 place-items-center rounded-[12px] text-sm font-semibold">
      <span className="relative">P</span>
    </span>
  );
}

/** Sidebar links over one white glass indicator that slides to the active link. */
function SideNav({ isActive }: { isActive: (href: string) => boolean }) {
  const active = NAV.findIndex((n) => isActive(n.href));
  const ROW = 44; // px: link height + gap
  return (
    <nav className="relative flex flex-col gap-1">
      {active >= 0 && (
        <span
          aria-hidden
          className="pill-on absolute inset-x-0 top-0 h-10 rounded-full"
          style={{ transform: `translateY(${active * ROW}px)`, transition: "var(--indicator-slide)" }}
        />
      )}
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href) ? "page" : undefined}
          className={cn(
            "btn relative flex h-10 items-center gap-3 px-3.5 text-sm transition-colors",
            isActive(href) ? "font-medium text-slate-900" : "text-slate-500 hover:text-slate-900",
          )}
        >
          <Icon size={18} className={isActive(href) ? "text-indigo-500" : undefined} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function XpCard() {
  const rewards = useStore((s) => s.rewards);
  const enabled = useStore((s) => s.gamificationEnabled);
  if (!enabled) return null;
  const xp = xpFor(ME, rewards);
  const lv = levelFor(xp);
  return (
    <Link href="/achievements" className="jelly btn mt-auto block rounded-[24px] p-4">
      <p className="relative text-xs opacity-85">Your level</p>
      <p className="relative text-lg font-semibold tracking-tight">{lv.level}</p>
      <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
        <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${lv.pct}%` }} />
      </div>
      <p className="relative mt-1.5 font-mono text-[11px] opacity-85">{xp} XP{lv.nextAt ? ` · ${lv.nextAt - xp} to ${lv.next}` : ""}</p>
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
    <header className="sticky top-0 z-30 flex items-center gap-3 bg-[#eef0f3]/55 px-4 pb-2 pt-3 backdrop-blur-xl [mask-image:linear-gradient(#000_80%,transparent)] md:px-6">
      <span className="md:hidden">
        <Logo />
      </span>
      <div className="relative max-w-md flex-1">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tasks…"
          aria-label="Search tasks"
          className="glass w-full rounded-full py-2.5 pl-10 pr-4 text-sm outline-none placeholder:text-slate-400 focus:ring-4 focus:ring-indigo-100"
        />
        {results.length > 0 && (
          <div className="glass-strong animate-pop absolute left-0 right-0 top-12 overflow-hidden rounded-[22px] p-1.5">
            {results.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  openTask(t.id);
                  setQ("");
                }}
                className="block w-full rounded-full px-3 py-2 text-left text-sm hover:bg-indigo-50"
              >
                {t.title}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {ready && <Notifications />}
        <div className="glass hidden items-center gap-2 rounded-full py-1 pl-1 pr-4 sm:flex">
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
        className="btn btn-glass relative grid h-10 w-10 place-items-center text-slate-500 hover:text-slate-900"
      >
        <Bell size={18} />
        {unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
      </button>
      {open && (
        <div className="glass-strong animate-pop absolute right-0 top-12 w-80 rounded-[26px] p-2">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-sm font-semibold">Notifications</p>
            <button onClick={markAllRead} className="text-xs text-indigo-600 hover:underline">
              Mark all read
            </button>
          </div>
          {notifications.map((n) => (
            <div key={n.id} className={cn("rounded-[18px] px-3 py-2.5", !n.read && "bg-indigo-50/70")}>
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
    <div className="btn-smoke animate-pop fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-medium md:bottom-8">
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
      <div className="glass-strong animate-pop rounded-[32px] px-10 py-8 text-center">
        <div className="text-5xl">🏆</div>
        <p className="mt-3 text-lg font-semibold">Team goal reached!</p>
        <p className="mt-1 text-sm text-slate-500">“{celebrate}” — the whole team earned the Goal Crushers badge.</p>
        <button onClick={dismiss} className="jelly btn mt-5 px-5 py-2.5 text-sm font-medium">
          Celebrate 🎉
        </button>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-64 rounded-full bg-white/60" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass h-28 rounded-[28px]" />
        ))}
      </div>
      <div className="glass h-72 rounded-[28px]" />
    </div>
  );
}
