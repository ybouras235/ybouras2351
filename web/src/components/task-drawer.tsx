"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Copy, Paperclip, Send, Trash2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { users } from "@/lib/seed";
import { timeAgo } from "@/lib/selectors";
import type { Priority } from "@/lib/types";
import { Avatar, Button, Drawer, Field, PRIORITY_LABEL, cn, inputCls } from "./ui";

const MAX_DESC = 250;

export function TaskDrawer() {
  const openTaskId = useStore((s) => s.openTaskId);
  const close = useStore((s) => s.openTask);
  return (
    <Drawer open={!!openTaskId} onClose={() => close(null)}>
      {openTaskId && <TaskDetails key={openTaskId} taskId={openTaskId} />}
    </Drawer>
  );
}

function renderMentions(body: string) {
  return body.split(/(@\w+)/g).map((part, i) =>
    part.startsWith("@") ? (
      <span key={i} className="rounded bg-indigo-50 px-1 font-medium text-indigo-600">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function TaskDetails({ taskId }: { taskId: string }) {
  const task = useStore((s) => s.tasks.find((t) => t.id === taskId));
  const project = useStore((s) => s.projects.find((p) => p.id === task?.projectId));
  const s = useStore.getState();
  const close = () => s.openTask(null);
  const [subtask, setSubtask] = useState("");
  const [comment, setComment] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!task || !project) return null;
  const update = (patch: Parameters<typeof s.updateTask>[1]) => useStore.getState().updateTask(task.id, patch);
  const doneCount = task.subtasks.filter((x) => x.done).length;
  const status = project.statuses.find((c) => c.id === task.statusId);

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2 border-b border-slate-900/[.06] px-6 py-4">
        <select
          aria-label="Status"
          value={task.statusId}
          onChange={(e) => update({ statusId: e.target.value })}
          className="pill-on rounded-full border px-3 py-1 text-xs font-medium outline-none"
          style={{ borderColor: status?.color, color: status?.color }}
        >
          {project.statuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="truncate text-xs text-slate-400">
          {project.icon} {project.name}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button aria-label="Duplicate task" title="Duplicate" onClick={() => s.duplicateTask(task.id)} className="btn rounded-full p-2 text-slate-400 hover:bg-white">
            <Copy size={16} />
          </button>
          <button aria-label="Delete task" title="Delete" onClick={() => setConfirmDelete(true)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500">
            <Trash2 size={16} />
          </button>
          <button aria-label="Close" onClick={close} className="btn rounded-full p-2 text-slate-400 hover:bg-white">
            <X size={18} />
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="mx-6 mt-4 flex items-center justify-between rounded-[20px] bg-rose-500/10 px-4 py-3 text-sm text-rose-700">
          Delete this task permanently?
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button className="bg-rose-500 hover:bg-rose-600" onClick={() => s.deleteTask(task.id)}>
              Delete
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-5 px-6 py-5">
        <input
          aria-label="Task name"
          value={task.title}
          onChange={(e) => update({ title: e.target.value })}
          className="w-full text-xl font-semibold text-slate-800 outline-none placeholder:text-slate-300"
          placeholder="Task name"
        />

        <Field label="Assignees">
          <div className="flex flex-wrap gap-2">
            {users.map((u) => {
              const on = task.assigneeIds.includes(u.id);
              return (
                <button
                  key={u.id}
                  onClick={() =>
                    update({ assigneeIds: on ? task.assigneeIds.filter((id) => id !== u.id) : [...task.assigneeIds, u.id] })
                  }
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-xs transition",
                    on ? "pill-on border-indigo-200 text-indigo-700" : "border-white/70 bg-white/40 text-slate-500 hover:bg-white/80",
                  )}
                >
                  <Avatar userId={u.id} size={22} ring={false} />
                  {u.name.split(" ")[0]}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Start date">
            <input type="date" className={inputCls} value={task.startDate ?? ""} onChange={(e) => update({ startDate: e.target.value || undefined })} />
          </Field>
          <Field label="Due date">
            <input type="date" className={inputCls} value={task.dueDate ?? ""} onChange={(e) => update({ dueDate: e.target.value || undefined })} />
          </Field>
          <Field label="Priority">
            <select className={inputCls} value={task.priority} onChange={(e) => update({ priority: e.target.value as Priority })}>
              {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Time (spent / estimate, h)">
            <div className="flex items-center gap-2">
              <input type="number" min={0} className={inputCls} value={task.spentHours ?? 0} onChange={(e) => update({ spentHours: +e.target.value })} />
              <span className="text-slate-300">/</span>
              <input type="number" min={0} className={inputCls} value={task.estimateHours ?? 0} onChange={(e) => update({ estimateHours: +e.target.value })} />
            </div>
          </Field>
        </div>

        <Field label="Description">
          <div className="relative">
            <textarea
              rows={4}
              maxLength={MAX_DESC}
              className={cn(inputCls, "resize-none pb-6")}
              placeholder="Add your description…"
              value={task.description}
              onChange={(e) => update({ description: e.target.value })}
            />
            <span className="absolute bottom-2 right-3 text-[10px] text-slate-400">
              {task.description.length}/{MAX_DESC}
            </span>
          </div>
        </Field>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="font-semibold text-slate-800">Subtasks</h4>
            <span className="text-xs text-slate-400">
              {doneCount}/{task.subtasks.length}
            </span>
          </div>
          <div className="space-y-2">
            {task.subtasks.map((st) => (
              <div key={st.id} className="glass group flex items-center gap-2.5 rounded-full px-4 py-2.5">
                <button aria-label={st.done ? "Mark not done" : "Mark done"} onClick={() => s.toggleSubtask(task.id, st.id)}>
                  {st.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-slate-300" />}
                </button>
                <span className={cn("flex-1 text-sm", st.done && "text-slate-400 line-through")}>{st.title}</span>
                <button
                  aria-label="Remove subtask"
                  onClick={() => s.removeSubtask(task.id, st.id)}
                  className="text-slate-300 opacity-0 transition hover:text-rose-500 group-hover:opacity-100"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!subtask.trim()) return;
                s.addSubtask(task.id, subtask.trim());
                setSubtask("");
              }}
            >
              <input className={inputCls} placeholder="+ Add subtask and press Enter" value={subtask} onChange={(e) => setSubtask(e.target.value)} />
            </form>
          </div>
        </div>

        <div>
          <h4 className="mb-2 flex items-center gap-2 font-semibold text-slate-800">
            Comments
            {task.attachments > 0 && (
              <span className="flex items-center gap-1 text-xs font-normal text-slate-400">
                <Paperclip size={12} /> {task.attachments} attachments
              </span>
            )}
          </h4>
          <div className="space-y-3">
            {task.comments.map((c) => (
              <div key={c.id} className="flex gap-2.5">
                <Avatar userId={c.authorId} size={28} ring={false} />
                <div className="well flex-1 rounded-[20px] rounded-tl-md px-3.5 py-2">
                  <p className="text-xs">
                    <span className="font-medium">{users.find((u) => u.id === c.authorId)?.name}</span>
                    <span className="ml-2 text-slate-400">{timeAgo(c.createdAt)}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-slate-700">{renderMentions(c.body)}</p>
                </div>
              </div>
            ))}
            {!task.comments.length && <p className="text-sm text-slate-400">No comments yet. Use @name to mention a teammate.</p>}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!comment.trim()) return;
              s.addComment(task.id, comment.trim());
              setComment("");
            }}
          >
            <input className={inputCls} placeholder="Write a comment… (@Sadia)" value={comment} onChange={(e) => setComment(e.target.value)} />
            <Button type="submit" aria-label="Send comment">
              <Send size={15} />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
