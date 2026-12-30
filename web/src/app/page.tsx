"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, FolderOpen, MessageSquare, SlidersHorizontal, Target } from "lucide-react";
import { useStore, countDoneSince } from "@/lib/store";
import { dayOf, localISO, ME, teams, users } from "@/lib/seed";
import { dueLabel, fmtDate, isDone, isOverdue, projectProgress, timeAgo, todayISO } from "@/lib/selectors";
import { Avatar, AvatarStack, Card, CardTitle, PriorityBadge, Progress, cn } from "@/components/ui";
import { Bars, Gauge, Ring } from "@/components/charts";

const WIDGETS = [
  ["teams", "Team cards"],
  ["summary", "Project summary"],
  ["progress", "Overall progress"],
  ["mytasks", "My tasks"],
  ["deadlines", "Upcoming deadlines"],
  ["weekly", "Weekly productivity"],
  ["activity", "Team activity"],
  ["goal", "Team goal"],
  ["workload", "Workload overview"],
] as const;
type WidgetId = (typeof WIDGETS)[number][0];

const STATUS_PILL: Record<string, string> = {
  active: "bg-amber-50 text-amber-600",
  planning: "bg-indigo-50 text-indigo-600",
  on_hold: "bg-slate-100 text-slate-500",
  completed: "bg-emerald-50 text-emerald-600",
  archived: "bg-slate-100 text-slate-400",
};

export default function Dashboard() {
  const { projects, tasks, activities, goals, hiddenWidgets, toggleWidget, openTask, gamificationEnabled } = useStore();
  const [customize, setCustomize] = useState(false);
  const show = (id: WidgetId) => !hiddenWidgets.includes(id);

  const live = projects.filter((p) => p.status !== "archived");
  const today = todayISO();
  const done = tasks.filter(isDone);
  const overdue = tasks.filter(isOverdue);
  const open = tasks.filter((t) => !isDone(t));
  const overall = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
  const myTasks = open.filter((t) => t.assigneeIds.includes(ME)).sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const upcoming = open.filter((t) => t.dueDate && t.dueDate >= today).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, 5);

  const week = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const iso = localISO(d);
    return {
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      values: [tasks.filter((t) => dayOf(t.createdAt) === iso).length, tasks.filter((t) => !!t.completedAt && dayOf(t.completedAt) === iso).length],
    };
  });

  const stats = [
    { label: "Active projects", value: live.filter((p) => p.status === "active").length, icon: FolderOpen, tint: "bg-[radial-gradient(circle_at_35%_30%,#e3d2ff,#8a5bff)] text-white" },
    { label: "Tasks to do", value: open.length, icon: Clock, tint: "bg-[radial-gradient(circle_at_35%_30%,#ffe1c2,#ff8a3d)] text-white" },
    { label: "Overdue", value: overdue.length, icon: AlertTriangle, tint: "bg-[radial-gradient(circle_at_35%_30%,#ffd0d6,#f43f5e)] text-white" },
    { label: "Completed", value: done.length, icon: CheckCircle2, tint: "bg-[radial-gradient(circle_at_35%_30%,#b8ffe4,#2fd3a0)] text-white" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-slate-900">Welcome back, {users.find((u) => u.id === ME)!.name.split(" ")[0]} 👋</h1>
          <p className="mt-1 text-sm text-slate-500">
            Team progress: <span className="font-mono font-medium text-slate-800">{overall}%</span> of all tasks done
          </p>
        </div>
        <div className="relative">
          <button onClick={() => setCustomize((c) => !c)} className="btn btn-smoke flex items-center gap-2 px-4 py-2.5 text-sm font-medium">
            <SlidersHorizontal size={15} /> Customize
          </button>
          {customize && (
            <div className="glass-strong animate-pop absolute right-0 top-12 z-20 w-56 rounded-[24px] p-2">
              {WIDGETS.map(([id, label]) => (
                <label key={id} className="flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm hover:bg-indigo-50">
                  <input type="checkbox" checked={show(id)} onChange={() => toggleWidget(id)} className="accent-indigo-500" />
                  {label}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tint }) => (
          <Card key={label} className="flex items-center gap-4 p-4">
            <span className={cn("grid h-11 w-11 place-items-center rounded-full shadow-[inset_0_1.5px_1px_rgba(255,255,255,.7),0_8px_16px_-8px_rgba(30,40,80,.4)]", tint)}>
              <Icon size={20} />
            </span>
            <div>
              <p className="text-[28px] font-normal leading-none tracking-[-1px] text-slate-900">{value}</p>
              <p className="mt-1 text-xs text-slate-500">{label}</p>
            </div>
          </Card>
        ))}
      </div>

      {show("teams") && (
        <div className="scrollbar-thin -mx-4 flex gap-4 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:px-0 xl:grid-cols-4">
          {teams.map((t, i) => {
            const teamProjects = projects.filter((p) => p.teamId === t.id);
            const teamTasks = tasks.filter((x) => teamProjects.some((p) => p.id === x.projectId));
            const pct = teamTasks.length ? Math.round((teamTasks.filter(isDone).length / teamTasks.length) * 100) : 0;
            const next = teamProjects.map((p) => p.dueDate).sort()[0];
            return (
              <Card key={t.id} className={cn("min-w-[240px] p-4", i === 0 && "outline-2 -outline-offset-4 outline-dashed outline-indigo-300/70")}>
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full text-sm font-semibold text-white shadow-[inset_0_1.5px_1px_rgba(255,255,255,.6)]" style={{ background: t.color }}>
                    {t.name[0]}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{t.name}</p>
                    <p className="text-xs text-slate-400">{t.stack}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <AvatarStack ids={t.memberIds} max={4} />
                </div>
                <div className="mt-3 flex justify-between text-xs">
                  <span className="font-medium">Progress</span>
                  <span className="font-mono text-slate-400">{pct}%</span>
                </div>
                <Progress value={pct} color={t.color} className="mt-1.5" />
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Clock size={12} /> {next ? dueLabel(next) : "No deadline"}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="flex items-center gap-1">
                      <MessageSquare size={12} className="text-indigo-400" />
                      {teamTasks.reduce((a, x) => a + x.comments.length, 0)}
                    </span>
                    <span className="flex items-center gap-1">
                      <CheckCircle2 size={12} className="text-amber-400" />
                      {teamTasks.length}
                    </span>
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        {show("summary") && (
          <Card className="xl:col-span-2">
            <CardTitle action={<Link href="/projects" className="text-xs font-medium text-indigo-600">See all</Link>}>Project summary</CardTitle>
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead className="text-xs text-slate-400">
                  <tr>
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Project manager</th>
                    <th className="pb-3 font-medium">Due date</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 text-right font-medium">Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {live.map((p) => {
                    const late = p.dueDate < today && projectProgress(p, tasks) < 100;
                    return (
                      <tr key={p.id} className="border-t border-slate-900/[.06]">
                        <td className="py-3">
                          <Link href="/board" onClick={() => useStore.getState().setActiveProject(p.id)} className="font-medium hover:text-indigo-600">
                            {p.icon} {p.name}
                          </Link>
                        </td>
                        <td className="py-3 text-slate-500">{users.find((u) => u.id === p.ownerId)?.name}</td>
                        <td className="py-3 text-slate-500">{fmtDate(p.dueDate)}</td>
                        <td className="py-3">
                          <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize", late ? "bg-rose-50 text-rose-600" : STATUS_PILL[p.status])}>
                            {late ? "At risk" : p.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-2">
                          <div className="flex justify-end">
                            <Ring value={projectProgress(p, tasks)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {show("progress") && (
          <Card>
            <CardTitle>Overall progress</CardTitle>
            <Gauge value={overall} label="Goal completion" caption={<>Ahead of plan by <em className="not-italic font-medium text-indigo-600">+{Math.max(0, overall - 20)}%</em></>} />
            <div className="mt-5 grid grid-cols-4 text-center">
              {[
                [tasks.length, "Total", "text-slate-800"],
                [done.length, "Completed", "text-emerald-500"],
                [overdue.length, "Delayed", "text-orange-500"],
                [open.length - overdue.length, "Ongoing", "text-indigo-500"],
              ].map(([v, l, c]) => (
                <div key={l as string}>
                  <p className={cn("font-mono text-xl font-medium", c as string)}>{v}</p>
                  <p className="text-[11px] text-slate-400">{l}</p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {show("mytasks") && (
          <Card>
            <CardTitle action={<span className="text-xs text-slate-400">{myTasks.length} open</span>}>My tasks</CardTitle>
            <div className="space-y-2">
              {myTasks.slice(0, 5).map((t) => (
                <button key={t.id} onClick={() => openTask(t.id)} className="btn flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/70">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", isOverdue(t) ? "bg-rose-500" : "bg-indigo-400")} />
                  <span className="flex-1 truncate text-sm">{t.title}</span>
                  <span className={cn("text-[11px]", isOverdue(t) ? "text-rose-500" : "text-slate-400")}>{dueLabel(t.dueDate)}</span>
                </button>
              ))}
              {!myTasks.length && <p className="py-6 text-center text-sm text-slate-400">All clear 🎉</p>}
            </div>
          </Card>
        )}

        {show("deadlines") && (
          <Card>
            <CardTitle>Upcoming deadlines</CardTitle>
            <div className="space-y-3">
              {upcoming.map((t) => (
                <button key={t.id} onClick={() => openTask(t.id)} className="flex w-full items-center gap-3 text-left">
                  <div className="glass grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-center leading-none text-indigo-600">
                    <span className="text-[10px] uppercase">{new Date(t.dueDate! + "T00:00").toLocaleDateString("en-US", { month: "short" })}</span>
                    <span className="font-mono text-sm font-semibold">{t.dueDate!.slice(8)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.title}</p>
                    <p className="text-xs text-slate-400">{projects.find((p) => p.id === t.projectId)?.name}</p>
                  </div>
                  <PriorityBadge priority={t.priority} />
                </button>
              ))}
            </div>
          </Card>
        )}

        {show("weekly") && (
          <Card>
            <CardTitle
              action={
                <div className="flex gap-3 text-[10px] text-slate-400">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ffb27a]" />Created</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#8A5BFF]" />Completed</span>
                </div>
              }
            >
              Weekly productivity
            </CardTitle>
            <Bars data={week} />
          </Card>
        )}

        {show("activity") && (
          <Card>
            <CardTitle>Team activity</CardTitle>
            <div className="space-y-3">
              {activities.slice(0, 6).map((a) => (
                <div key={a.id} className="flex gap-3">
                  <Avatar userId={a.actorId} size={28} ring={false} />
                  <p className="text-[13px] leading-snug text-slate-600">
                    <span className="font-medium text-slate-800">{users.find((u) => u.id === a.actorId)?.name.split(" ")[0]}</span> {a.verb}{" "}
                    <span className="font-medium text-slate-800">{a.target}</span> {a.detail}
                    <span className="block text-[11px] text-slate-400">{timeAgo(a.createdAt)}</span>
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {show("goal") && gamificationEnabled &&
          goals.map((g) => {
            const have = countDoneSince(tasks, g.since);
            return (
              <Card key={g.id} className="jelly">
                <div className="relative flex items-center gap-2 text-sm opacity-90">
                  <Target size={16} /> Team goal
                </div>
                <p className="relative mt-2 text-lg font-semibold tracking-tight">{g.title}</p>
                <p className="relative mt-4 text-[44px] font-normal leading-none tracking-[-2px]">
                  {Math.min(have, g.target)} <span className="text-base opacity-70">/ {g.target}</span>
                </p>
                <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.min(100, (have / g.target) * 100)}%` }} />
                </div>
                <p className="relative mt-2 text-xs opacity-85">{have >= g.target ? "Goal reached — nice work, team! 🎉" : `${g.target - have} tasks to go. Everyone counts.`}</p>
              </Card>
            );
          })}

        {show("workload") && (
          <Card>
            <CardTitle>Workload overview</CardTitle>
            <div className="space-y-3">
              {users.map((u) => {
                const n = open.filter((t) => t.assigneeIds.includes(u.id)).length;
                return (
                  <div key={u.id} className="flex items-center gap-3">
                    <Avatar userId={u.id} size={26} ring={false} />
                    <span className="w-24 truncate text-[13px]">{u.name.split(" ")[0]}</span>
                    <Progress value={(n / 6) * 100} color={n > 4 ? "linear-gradient(90deg,#ffb27a,#ff8a3d)" : undefined} />
                    <span className="w-6 text-right font-mono text-xs text-slate-500">{n}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
