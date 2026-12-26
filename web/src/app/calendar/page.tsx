"use client";

import { useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { localISO as iso, users } from "@/lib/seed";
import { todayISO } from "@/lib/selectors";
import type { Task } from "@/lib/types";
import { Segmented, cn, compactCls } from "@/components/ui";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A person with 3+ open tasks due on the same day is flagged as a scheduling conflict. */
function conflicts(dayTasks: Task[]) {
  const counts = new Map<string, number>();
  dayTasks.filter((t) => !t.completedAt).forEach((t) => t.assigneeIds.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1)));
  return [...counts].filter(([, n]) => n >= 3).map(([id]) => users.find((u) => u.id === id)?.name.split(" ")[0]);
}

export default function CalendarPage() {
  const { tasks, projects, updateTask, openTask } = useStore();
  const [mode, setMode] = useState<"month" | "week">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [projectId, setProjectId] = useState("all");
  const [dragId, setDragId] = useState<string | null>(null);

  const visible = tasks.filter((t) => t.dueDate && (projectId === "all" || t.projectId === projectId));
  const color = (t: Task) => projects.find((p) => p.id === t.projectId)?.color ?? "#6366F1";

  // build the grid of days (Monday-first)
  const days: Date[] = [];
  if (mode === "month") {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - ((first.getDay() + 6) % 7));
    for (let i = 0; i < 42; i++) days.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  } else {
    const start = new Date(cursor);
    start.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7));
    for (let i = 0; i < 7; i++) days.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }

  const shift = (dir: number) =>
    setCursor((c) => (mode === "month" ? new Date(c.getFullYear(), c.getMonth() + dir, 1) : new Date(c.getFullYear(), c.getMonth(), c.getDate() + 7 * dir)));
  const today = todayISO();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-slate-900">Calendar</h1>
        <div className="glass flex items-center gap-1 rounded-full p-1">
          <button aria-label="Previous" onClick={() => shift(-1)} className="btn rounded-full p-1.5 hover:bg-white"><ChevronLeft size={16} /></button>
          <span className="min-w-36 text-center text-sm font-medium">{cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
          <button aria-label="Next" onClick={() => shift(1)} className="btn rounded-full p-1.5 hover:bg-white"><ChevronRight size={16} /></button>
        </div>
        <button onClick={() => setCursor(new Date())} className="btn btn-glass px-4 py-2 text-sm font-medium">Today</button>
        <div className="ml-auto flex gap-2">
          <select aria-label="Project filter" className={compactCls} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Segmented value={mode} onChange={setMode} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }]} />
        </div>
      </div>

      <div className="glass scrollbar-thin overflow-x-auto rounded-[30px]">
        <div className="grid min-w-[720px] grid-cols-7">
          {WEEKDAYS.map((d) => (
            <div key={d} className="border-b border-slate-900/[.06] px-3 py-2.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">{d}</div>
          ))}
          {days.map((d) => {
            const key = iso(d);
            const dayTasks = visible.filter((t) => t.dueDate === key);
            const clash = conflicts(dayTasks);
            const outside = mode === "month" && d.getMonth() !== cursor.getMonth();
            return (
              <div
                key={key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId) updateTask(dragId, { dueDate: key });
                  setDragId(null);
                }}
                className={cn("border-b border-r border-slate-900/[.05] p-1.5 transition", mode === "month" ? "min-h-28" : "min-h-80", outside && "bg-slate-900/[.025]", clash.length > 0 && "bg-orange-400/10")}
              >
                <div className="mb-1 flex items-center justify-between px-1">
                  <span className={cn("grid h-6 w-6 place-items-center rounded-full text-xs", key === today ? "jelly font-semibold" : outside ? "text-slate-300" : "text-slate-600")}>
                    {d.getDate()}
                  </span>
                  {clash.length > 0 && (
                    <span title={`Overloaded: ${clash.join(", ")}`} className="text-amber-500"><AlertTriangle size={13} /></span>
                  )}
                </div>
                <div className="space-y-1">
                  {dayTasks.map((t) => (
                    <button
                      key={t.id}
                      draggable
                      onDragStart={() => setDragId(t.id)}
                      onClick={() => openTask(t.id)}
                      className={cn("btn block w-full truncate rounded-full px-2 py-1 text-left text-[11px] font-medium", t.completedAt && "line-through opacity-50")}
                      style={{ background: color(t) + "1F", color: color(t) }}
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-slate-400">Drag a task to another day to reschedule it. Days with ⚠ have someone with 3+ tasks due at once.</p>
    </div>
  );
}
