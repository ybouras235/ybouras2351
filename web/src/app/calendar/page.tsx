"use client";

import { useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { localISO as iso, users } from "@/lib/seed";
import { todayISO } from "@/lib/selectors";
import type { Task } from "@/lib/types";
import { cn, compactCls } from "@/components/ui";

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
        <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-sm">
          <button aria-label="Previous" onClick={() => shift(-1)} className="rounded-lg p-1.5 hover:bg-slate-100"><ChevronLeft size={16} /></button>
          <span className="min-w-36 text-center text-sm font-medium">{cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
          <button aria-label="Next" onClick={() => shift(1)} className="rounded-lg p-1.5 hover:bg-slate-100"><ChevronRight size={16} /></button>
        </div>
        <button onClick={() => setCursor(new Date())} className="rounded-xl bg-white px-3 py-2 text-sm shadow-sm">Today</button>
        <div className="ml-auto flex gap-2">
          <select aria-label="Project filter" className={compactCls} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="flex rounded-xl bg-white p-1 shadow-sm">
            {(["month", "week"] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={cn("rounded-lg px-3 py-1.5 text-sm capitalize", mode === m ? "bg-indigo-50 font-medium text-indigo-600" : "text-slate-500")}>{m}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="scrollbar-thin overflow-x-auto rounded-3xl border border-slate-200/70 bg-white">
        <div className="grid min-w-[720px] grid-cols-7">
          {WEEKDAYS.map((d) => (
            <div key={d} className="border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-400">{d}</div>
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
                className={cn("border-b border-r border-slate-100 p-1.5 transition", mode === "month" ? "min-h-28" : "min-h-80", outside && "bg-slate-50/60", clash.length > 0 && "bg-amber-50/60")}
              >
                <div className="mb-1 flex items-center justify-between px-1">
                  <span className={cn("grid h-6 w-6 place-items-center rounded-full text-xs", key === today ? "bg-indigo-500 font-semibold text-white" : outside ? "text-slate-300" : "text-slate-600")}>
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
                      className={cn("block w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] font-medium", t.completedAt && "line-through opacity-50")}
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
