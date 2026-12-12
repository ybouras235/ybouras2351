"use client";

import { useMemo, useState } from "react";
import {
  DndContext, DragOverlay, PointerSensor, KeyboardSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, CheckSquare, Columns3, List, MessageSquare, Paperclip, Plus, Search } from "lucide-react";
import { useStore } from "@/lib/store";
import { users } from "@/lib/seed";
import { dueLabel, fmtDate, isOverdue, todayISO, daysUntil } from "@/lib/selectors";
import type { Priority, StatusColumn, Task } from "@/lib/types";
import { AvatarStack, PRIORITY_LABEL, PriorityBadge, cn, inputCls, compactCls } from "@/components/ui";

type DueFilter = "all" | "overdue" | "week" | "none";

export default function BoardPage() {
  const projects = useStore((s) => s.projects);
  const allTasks = useStore((s) => s.tasks);
  const activeProjectId = useStore((s) => s.activeProjectId);
  const setActiveProject = useStore((s) => s.setActiveProject);
  const project = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const [view, setView] = useState<"board" | "list">("board");
  const [q, setQ] = useState("");
  const [assignee, setAssignee] = useState("all");
  const [priority, setPriority] = useState<"all" | Priority>("all");
  const [due, setDue] = useState<DueFilter>("all");

  const tasks = useMemo(() => {
    if (!project) return [];
    return allTasks
      .filter((t) => t.projectId === project.id)
      .filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()))
      .filter((t) => assignee === "all" || t.assigneeIds.includes(assignee))
      .filter((t) => priority === "all" || t.priority === priority)
      .filter((t) => {
        if (due === "overdue") return isOverdue(t);
        if (due === "week") return !!t.dueDate && t.dueDate >= todayISO() && daysUntil(t.dueDate) <= 7;
        if (due === "none") return !t.dueDate;
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [allTasks, project, q, assignee, priority, due]);

  if (!project) return <p className="text-slate-500">No project yet. Create one from the Projects page.</p>;

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-2xl shadow-sm">{project.icon}</span>
        <div className="min-w-0">
          <select
            aria-label="Project"
            value={project.id}
            onChange={(e) => setActiveProject(e.target.value)}
            className="max-w-[80vw] cursor-pointer bg-transparent text-xl font-semibold tracking-tight outline-none"
          >
            {projects.filter((p) => p.status !== "archived").map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-400">
            {fmtDate(project.startDate)} → {fmtDate(project.dueDate)} · <span className="capitalize">{project.status.replace("_", " ")}</span>
          </p>
        </div>
        <div className="ml-auto flex rounded-xl bg-white p-1 shadow-sm">
          {([["board", Columns3, "Board"], ["list", List, "List"]] as const).map(([v, Icon, label]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm", view === v ? "bg-indigo-50 font-medium text-indigo-600" : "text-slate-500")}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Filter tasks" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter tasks…" className={cn(inputCls, "pl-9")} />
        </div>
        <select aria-label="Assignee filter" className={compactCls} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="all">All assignees</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select aria-label="Priority filter" className={compactCls} value={priority} onChange={(e) => setPriority(e.target.value as "all" | Priority)}>
          <option value="all">All priorities</option>
          {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <select aria-label="Due date filter" className={compactCls} value={due} onChange={(e) => setDue(e.target.value as DueFilter)}>
          <option value="all">Any date</option>
          <option value="overdue">Overdue</option>
          <option value="week">Due in 7 days</option>
          <option value="none">No date</option>
        </select>
      </div>

      {view === "board" ? <Kanban projectId={project.id} columns={project.statuses} tasks={tasks} /> : <ListView columns={project.statuses} tasks={tasks} />}
    </div>
  );
}

function Kanban({ projectId, columns, tasks }: { projectId: string; columns: StatusColumn[]; tasks: Task[] }) {
  const moveTask = useStore((s) => s.moveTask);
  const addColumn = useStore((s) => s.addColumn);
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const active = tasks.find((t) => t.id === activeId);

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const over = e.over?.id ? String(e.over.id) : null;
    if (!over) return;
    const id = String(e.active.id);
    if (over.startsWith("col:")) return moveTask(id, over.slice(4), null);
    const target = tasks.find((t) => t.id === over);
    if (target && target.id !== id) moveTask(id, target.statusId, target.id);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div className="scrollbar-thin -mx-4 flex flex-1 snap-x gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
        {columns.map((col) => (
          <Column key={col.id} projectId={projectId} col={col} tasks={tasks.filter((t) => t.statusId === col.id)} />
        ))}
        <button
          onClick={() => {
            const name = prompt("Column name");
            if (name?.trim()) addColumn(projectId, name.trim());
          }}
          className="flex h-12 w-64 shrink-0 items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500 hover:bg-white"
        >
          <Plus size={16} /> Add column
        </button>
      </div>
      <DragOverlay>{active ? <TaskCard task={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({ projectId, col, tasks }: { projectId: string; col: StatusColumn; tasks: Task[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${col.id}` });
  const createTask = useStore((s) => s.createTask);
  const setWipLimit = useStore((s) => s.setWipLimit);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const overLimit = col.wipLimit !== undefined && tasks.length > col.wipLimit;

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex w-[82vw] shrink-0 snap-start flex-col rounded-3xl border bg-slate-100/60 p-3 transition sm:w-72",
        isOver ? "border-indigo-300 bg-indigo-50/60" : "border-slate-200/70",
        overLimit && "border-rose-300 bg-rose-50/50",
      )}
    >
      <header className="mb-3 flex items-center gap-2 px-1">
        <span className="h-2 w-2 rounded-full" style={{ background: col.color }} />
        <h3 className="text-sm font-semibold">{col.name}</h3>
        <button
          title="Set WIP limit"
          onClick={() => {
            const v = prompt(`WIP limit for "${col.name}" (empty = none)`, col.wipLimit?.toString() ?? "");
            if (v === null) return;
            setWipLimit(projectId, col.id, v.trim() ? Math.max(1, parseInt(v, 10) || 1) : undefined);
          }}
          className={cn("ml-auto rounded-md border px-1.5 py-0.5 text-[10px] font-medium", overLimit ? "border-rose-300 bg-rose-100 text-rose-600" : "border-slate-200 bg-white text-slate-500")}
        >
          {tasks.length}
          {col.wipLimit !== undefined ? ` / ${col.wipLimit} WIP` : " total"}
        </button>
      </header>
      <button
        onClick={() => setAdding(true)}
        className="mb-3 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium text-white shadow-sm"
        style={{ background: col.color }}
      >
        <Plus size={14} /> Add new task
      </button>
      {adding && (
        <form
          className="mb-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) createTask(projectId, col.id, title.trim());
            setTitle("");
            setAdding(false);
          }}
        >
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => !title && setAdding(false)} placeholder="Task title, then Enter" className={inputCls} />
        </form>
      )}
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-24 flex-1 flex-col gap-2.5">
          {tasks.map((t) => (
            <SortableCard key={t.id} task={t} />
          ))}
          {!tasks.length && <p className="py-6 text-center text-xs text-slate-400">Drop tasks here</p>}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && "opacity-30")} {...attributes} {...listeners}>
      <TaskCard task={task} />
    </div>
  );
}

function TaskCard({ task, overlay }: { task: Task; overlay?: boolean }) {
  const openTask = useStore((s) => s.openTask);
  const late = isOverdue(task);
  const subDone = task.subtasks.filter((s) => s.done).length;
  return (
    <article
      onClick={() => openTask(task.id)}
      className={cn(
        "cursor-grab rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition hover:border-indigo-200 hover:shadow-md active:cursor-grabbing",
        overlay && "rotate-2 shadow-xl ring-2 ring-indigo-300",
        task.completedAt && "opacity-80",
      )}
    >
      <div className="flex items-center gap-1.5">
        <PriorityBadge priority={task.priority} />
        {task.dueDate && (
          <span className={cn("flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]", late ? "bg-rose-50 font-medium text-rose-600" : "bg-slate-50 text-slate-500")}>
            <CalendarDays size={11} /> {task.completedAt ? fmtDate(task.dueDate).replace(/, \d+$/, "") : dueLabel(task.dueDate)}
          </span>
        )}
      </div>
      <p className={cn("mt-2 text-sm font-medium leading-snug text-slate-800", task.completedAt && "line-through decoration-slate-300")}>{task.title}</p>
      {task.subtasks.length > 0 && (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-indigo-400" style={{ width: `${(subDone / task.subtasks.length) * 100}%` }} />
        </div>
      )}
      <div className="mt-3 flex items-center justify-between">
        <AvatarStack ids={task.assigneeIds} size={24} />
        <div className="flex items-center gap-2.5 text-[11px] text-slate-400">
          {task.subtasks.length > 0 && (
            <span className="flex items-center gap-1">
              <CheckSquare size={12} /> {subDone}/{task.subtasks.length}
            </span>
          )}
          {task.attachments > 0 && (
            <span className="flex items-center gap-1">
              <Paperclip size={12} /> {task.attachments}
            </span>
          )}
          <span className="flex items-center gap-1">
            <MessageSquare size={12} /> {task.comments.length}
          </span>
        </div>
      </div>
    </article>
  );
}

function ListView({ columns, tasks }: { columns: StatusColumn[]; tasks: Task[] }) {
  const openTask = useStore((s) => s.openTask);
  const updateTask = useStore((s) => s.updateTask);
  return (
    <div className="space-y-5">
      {columns.map((col) => {
        const rows = tasks.filter((t) => t.statusId === col.id);
        return (
          <div key={col.id} className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
              <span className="h-2 w-2 rounded-full" style={{ background: col.color }} />
              <h3 className="text-sm font-semibold">{col.name}</h3>
              <span className="text-xs text-slate-400">{rows.length}</span>
            </div>
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[640px] text-[13px]">
                <tbody>
                  {rows.map((t) => (
                    <tr key={t.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-2.5">
                        <button onClick={() => openTask(t.id)} className="text-left font-medium hover:text-indigo-600">
                          {t.title}
                        </button>
                      </td>
                      <td className="w-28 px-2">
                        <AvatarStack ids={t.assigneeIds} size={22} />
                      </td>
                      <td className="w-32 px-2">
                        <select
                          aria-label="Change status"
                          value={t.statusId}
                          onChange={(e) => updateTask(t.id, { statusId: e.target.value })}
                          className="rounded-lg bg-transparent py-1 text-xs text-slate-600 outline-none hover:bg-slate-100"
                        >
                          {columns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="w-24 px-2">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className={cn("w-32 px-4 text-right text-xs", isOverdue(t) ? "font-medium text-rose-500" : "text-slate-400")}>{fmtDate(t.dueDate)}</td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td className="px-4 py-3 text-xs text-slate-400">No tasks</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
