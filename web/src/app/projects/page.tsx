"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, Copy, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { teams, users } from "@/lib/seed";
import { dueLabel, isOverdue, projectProgress } from "@/lib/selectors";
import type { Priority, ProjectStatus } from "@/lib/types";
import { AvatarStack, Button, Card, EmptyState, Field, Modal, PRIORITY_LABEL, PriorityBadge, Progress, cn, inputCls } from "@/components/ui";

const STATUSES: ProjectStatus[] = ["planning", "active", "on_hold", "completed", "archived"];
const COLORS = ["#6366F1", "#8B5CF6", "#F97362", "#10B981", "#F59E0B", "#0EA5E9"];
const ICONS = ["🚀", "🍔", "🛒", "🎨", "📣", "🧪", "📱", "💡"];

export default function ProjectsPage() {
  const { projects, tasks, setActiveProject, updateProject, archiveProject, duplicateProject, deleteProject } = useStore();
  const [filter, setFilter] = useState<ProjectStatus | "all">("all");
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const list = projects.filter((p) => (filter === "all" ? p.status !== "archived" : p.status === filter));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-slate-500">{projects.filter((p) => p.status !== "archived").length} projects in this workspace</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus size={16} /> New project
        </Button>
      </div>

      <div className="scrollbar-thin flex gap-2 overflow-x-auto">
        {(["all", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={cn("whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm capitalize", filter === s ? "bg-slate-900 text-white" : "bg-white text-slate-500 hover:text-slate-800")}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      {!list.length ? (
        <EmptyState emoji="🗂️" title="No projects here" body="Create a project to start organising your team's work." action={<Button onClick={() => setCreating(true)}>New project</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const pt = tasks.filter((t) => t.projectId === p.id);
            const pct = projectProgress(p, tasks);
            const late = pt.filter(isOverdue).length;
            return (
              <Card key={p.id} className="relative flex flex-col">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl text-xl" style={{ background: p.color + "1A" }}>
                    {p.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href="/board" onClick={() => setActiveProject(p.id)} className="block truncate font-semibold hover:text-indigo-600">
                      {p.name}
                    </Link>
                    <p className="line-clamp-2 text-xs text-slate-500">{p.description}</p>
                  </div>
                  <button aria-label="Project actions" onClick={() => setMenu(menu === p.id ? null : p.id)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                    <MoreHorizontal size={18} />
                  </button>
                  {menu === p.id && (
                    <div className="animate-pop absolute right-4 top-12 z-10 w-44 rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-xl" onMouseLeave={() => setMenu(null)}>
                      <button onClick={() => { duplicateProject(p.id); setMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        <Copy size={14} /> Duplicate
                      </button>
                      <button onClick={() => { archiveProject(p.id); setMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        <Archive size={14} /> Archive
                      </button>
                      <button onClick={() => { setConfirm(p.id); setMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-rose-600 hover:bg-rose-50">
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Project status"
                    value={p.status}
                    onChange={(e) => updateProject(p.id, { status: e.target.value as ProjectStatus })}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600 outline-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                  <PriorityBadge priority={p.priority} />
                  {late > 0 && <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-600">{late} overdue</span>}
                </div>
                <div className="mt-4 flex justify-between text-xs">
                  <span className="text-slate-500">
                    {pt.filter((t) => t.completedAt).length}/{pt.length} tasks
                  </span>
                  <span className="font-medium">{pct}%</span>
                </div>
                <Progress value={pct} color={p.color} className="mt-1.5" />
                <div className="mt-4 flex items-center justify-between">
                  <AvatarStack ids={p.memberIds} max={4} />
                  <span className="text-xs text-slate-400">{dueLabel(p.dueDate)}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <NewProjectModal open={creating} onClose={() => setCreating(false)} />
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Delete project?">
        <p className="text-sm text-slate-600">
          This permanently removes <b>{projects.find((p) => p.id === confirm)?.name}</b> and all its tasks. Archiving keeps the history instead.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="outline" onClick={() => { archiveProject(confirm!); setConfirm(null); }}>Archive instead</Button>
          <Button className="bg-rose-500 hover:bg-rose-600" onClick={() => { deleteProject(confirm!); setConfirm(null); }}>Delete</Button>
        </div>
      </Modal>
    </div>
  );
}

function NewProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const createProject = useStore((s) => s.createProject);
  const [form, setForm] = useState({ name: "", description: "", color: COLORS[0], icon: ICONS[0], teamId: teams[0].id, dueDate: "", priority: "medium" as Priority });
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <Modal open={open} onClose={onClose} title="New project">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!form.name.trim() || !form.dueDate) return setError("Name and target end date are required.");
          createProject({ ...form, name: form.name.trim() });
          setForm((f) => ({ ...f, name: "", description: "" }));
          setError("");
          onClose();
        }}
      >
        <Field label="Name">
          <input autoFocus className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Mobile app v2" />
        </Field>
        <Field label="Description">
          <textarea rows={2} className={cn(inputCls, "resize-none")} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Team">
            <select className={inputCls} value={form.teamId} onChange={(e) => set({ teamId: e.target.value })}>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Target end date">
            <input type="date" className={inputCls} value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
          </Field>
          <Field label="Priority">
            <select className={inputCls} value={form.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>
              {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
              ))}
            </select>
          </Field>
          <Field label="Owner">
            <input disabled className={cn(inputCls, "bg-slate-50")} value={users[0].name} />
          </Field>
        </div>
        <Field label="Color & icon">
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((c) => (
              <button type="button" key={c} aria-label={`Color ${c}`} onClick={() => set({ color: c })} className={cn("h-7 w-7 rounded-full", form.color === c && "ring-2 ring-offset-2")} style={{ background: c, ["--tw-ring-color" as string]: c }} />
            ))}
            <span className="mx-1 h-6 w-px bg-slate-200" />
            {ICONS.map((i) => (
              <button type="button" key={i} onClick={() => set({ icon: i })} className={cn("grid h-8 w-8 place-items-center rounded-lg text-lg", form.icon === i ? "bg-indigo-50 ring-1 ring-indigo-300" : "hover:bg-slate-50")}>
                {i}
              </button>
            ))}
          </div>
        </Field>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Create project</Button>
        </div>
      </form>
    </Modal>
  );
}
