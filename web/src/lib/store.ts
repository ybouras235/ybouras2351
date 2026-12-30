"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { buildSeed, dayOf, defaultStatuses, localISO, ME } from "./seed";
import type {
  Activity,
  Notification,
  Priority,
  Project,
  RewardEvent,
  Task,
  TeamGoal,
} from "./types";

const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();

export const PRIORITY_XP: Record<Priority, number> = { urgent: 30, high: 20, medium: 15, low: 10 };
export const EARLY_BONUS = 10;

interface State {
  seeded: boolean;
  projects: Project[];
  tasks: Task[];
  activities: Activity[];
  notifications: Notification[];
  rewards: RewardEvent[];
  goals: TeamGoal[];
  gamificationEnabled: boolean;
  hiddenWidgets: string[];
  toggleWidget: (id: string) => void;
  activeProjectId: string;
  openTaskId: string | null;
  celebrate: string | null;
  toast: string | null;

  seed: () => void;
  resetDemo: () => void;
  setActiveProject: (id: string) => void;
  openTask: (id: string | null) => void;
  dismissCelebration: () => void;
  showToast: (msg: string | null) => void;

  createProject: (p: Pick<Project, "name" | "description" | "color" | "icon" | "teamId" | "dueDate" | "priority">) => string;
  updateProject: (id: string, patch: Partial<Project>) => void;
  archiveProject: (id: string) => void;
  duplicateProject: (id: string) => void;
  deleteProject: (id: string) => void;
  setWipLimit: (projectId: string, statusId: string, limit: number | undefined) => void;
  addColumn: (projectId: string, name: string) => void;

  createTask: (projectId: string, statusId: string, title: string) => string;
  updateTask: (id: string, patch: Partial<Task>) => void;
  moveTask: (id: string, statusId: string, beforeTaskId?: string | null) => void;
  duplicateTask: (id: string) => void;
  deleteTask: (id: string) => void;
  addComment: (taskId: string, body: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  removeSubtask: (taskId: string, subtaskId: string) => void;

  markAllRead: () => void;
  setGamification: (on: boolean) => void;
}

function isDoneStatus(project: Project | undefined, statusId: string) {
  return !!project?.statuses.find((s) => s.id === statusId)?.done;
}

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const log = (verb: string, target: string, detail?: string) =>
        set((s) => ({
          activities: [{ id: uid(), actorId: ME, verb, target, detail, createdAt: now() }, ...s.activities].slice(0, 50),
        }));

      /** Award XP once per (task, user). Re-completing a reopened task never pays twice. */
      const reward = (task: Task) => {
        const s = get();
        if (!s.gamificationEnabled) return;
        const completedAt = new Date();
        const early = task.dueDate ? completedAt <= new Date(task.dueDate + "T23:59:59") : false;
        const fresh: RewardEvent[] = [];
        for (const userId of task.assigneeIds) {
          if (s.rewards.some((r) => r.taskId === task.id && r.userId === userId)) continue;
          fresh.push({
            id: uid(), userId, taskId: task.id, createdAt: now(),
            xp: PRIORITY_XP[task.priority] + (early ? EARLY_BONUS : 0),
            reason: early ? "Completed before due date" : "Completed a task",
          });
        }
        if (!fresh.length) return;
        set({ rewards: [...s.rewards, ...fresh] });
        const mine = fresh.find((r) => r.userId === ME);
        if (mine) get().showToast(`+${mine.xp} XP · ${mine.reason}`);

        // team goal check
        for (const g of get().goals) {
          const before = countDoneSince(s.tasks, g.since);
          const after = countDoneSince(get().tasks, g.since);
          if (before < g.target && after >= g.target) set({ celebrate: g.title });
        }
      };

      const applyStatus = (task: Task, statusId: string): Task => {
        const project = get().projects.find((p) => p.id === task.projectId);
        const nowDone = isDoneStatus(project, statusId);
        const wasDone = isDoneStatus(project, task.statusId);
        return {
          ...task,
          statusId,
          completedAt: nowDone ? (wasDone ? task.completedAt : now()) : undefined,
        };
      };

      return {
        seeded: false,
        projects: [],
        tasks: [],
        activities: [],
        notifications: [],
        rewards: [],
        goals: [],
        gamificationEnabled: true,
        hiddenWidgets: [],
        toggleWidget: (id) =>
          set((s) => ({ hiddenWidgets: s.hiddenWidgets.includes(id) ? s.hiddenWidgets.filter((w) => w !== id) : [...s.hiddenWidgets, id] })),
        activeProjectId: "p1",
        openTaskId: null,
        celebrate: null,
        toast: null,

        seed: () => {
          if (get().seeded) return;
          const d = buildSeed();
          // historical XP for already-done tasks so the demo has a populated profile
          const rewards: RewardEvent[] = d.tasks
            .filter((t) => t.statusId === "done")
            .flatMap((t) =>
              t.assigneeIds.map((userId) => ({
                id: uid(), userId, taskId: t.id, xp: PRIORITY_XP[t.priority] + EARLY_BONUS,
                reason: "Completed before due date", createdAt: t.completedAt ?? now(),
              })),
            );
          set({ ...d, rewards, seeded: true });
        },
        resetDemo: () => {
          set({ seeded: false, openTaskId: null, activeProjectId: "p1" });
          get().seed();
        },
        setActiveProject: (id) => set({ activeProjectId: id }),
        openTask: (id) => set({ openTaskId: id }),
        dismissCelebration: () => set({ celebrate: null }),
        showToast: (msg) => set({ toast: msg }),

        createProject: (p) => {
          const id = uid();
          const team = p.teamId;
          set((s) => ({
            projects: [
              ...s.projects,
              {
                ...p, id, ownerId: ME, memberIds: [ME], status: "planning", teamId: team,
                startDate: localISO(new Date()), statuses: defaultStatuses(), tags: [],
              },
            ],
            activeProjectId: id,
          }));
          log("created project", p.name);
          return id;
        },
        updateProject: (id, patch) =>
          set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
        archiveProject: (id) => {
          get().updateProject(id, { status: "archived" });
          log("archived project", get().projects.find((p) => p.id === id)?.name ?? "");
        },
        duplicateProject: (id) => {
          const src = get().projects.find((p) => p.id === id);
          if (!src) return;
          const newId = uid();
          set((s) => ({
            projects: [...s.projects, { ...src, id: newId, name: `${src.name} (copy)`, status: "planning" }],
            tasks: [
              ...s.tasks,
              ...s.tasks
                .filter((t) => t.projectId === id)
                .map((t) => ({ ...t, id: uid(), projectId: newId, comments: [], statusId: "todo", completedAt: undefined })),
            ],
          }));
        },
        deleteProject: (id) =>
          set((s) => {
            const taskIds = new Set(s.tasks.filter((t) => t.projectId === id).map((t) => t.id));
            return {
              projects: s.projects.filter((p) => p.id !== id),
              tasks: s.tasks.filter((t) => t.projectId !== id),
              rewards: s.rewards.filter((r) => !taskIds.has(r.taskId)),
              activeProjectId: s.activeProjectId === id ? s.projects.find((p) => p.id !== id)?.id ?? "" : s.activeProjectId,
            };
          }),
        setWipLimit: (projectId, statusId, limit) =>
          set((s) => ({
            projects: s.projects.map((p) =>
              p.id !== projectId ? p : { ...p, statuses: p.statuses.map((c) => (c.id === statusId ? { ...c, wipLimit: limit } : c)) },
            ),
          })),
        addColumn: (projectId, name) =>
          set((s) => ({
            projects: s.projects.map((p) => {
              if (p.id !== projectId) return p;
              const doneIdx = p.statuses.findIndex((c) => c.done);
              const col = { id: uid(), name, color: "#64748B" };
              const statuses = [...p.statuses];
              statuses.splice(doneIdx === -1 ? statuses.length : doneIdx, 0, col);
              return { ...p, statuses };
            }),
          })),

        createTask: (projectId, statusId, title) => {
          const id = uid();
          const order = Math.max(0, ...get().tasks.map((t) => t.order)) + 1;
          set((s) => ({
            tasks: [
              ...s.tasks,
              {
                id, projectId, title, description: "", statusId, priority: "medium", assigneeIds: [ME],
                tags: [], subtasks: [], comments: [], attachments: 0, order, createdAt: now(),
              },
            ],
          }));
          log("created", title);
          return id;
        },
        updateTask: (id, patch) => {
          const task = get().tasks.find((t) => t.id === id);
          if (!task) return;
          let next = { ...task, ...patch };
          if (patch.statusId && patch.statusId !== task.statusId) next = applyStatus({ ...next, statusId: task.statusId }, patch.statusId);
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? next : t)) }));
          if (next.completedAt && !task.completedAt) {
            log("completed", next.title);
            reward(next);
          }
        },
        moveTask: (id, statusId, beforeTaskId) => {
          const task = get().tasks.find((t) => t.id === id);
          if (!task) return;
          const moved = applyStatus(task, statusId);
          // reorder: place before `beforeTaskId`, or at end of column
          const column = get()
            .tasks.filter((t) => t.projectId === task.projectId && t.statusId === statusId && t.id !== id)
            .sort((a, b) => a.order - b.order);
          const idx = beforeTaskId ? column.findIndex((t) => t.id === beforeTaskId) : -1;
          const prev = idx === -1 ? column[column.length - 1] : column[idx - 1];
          const next = idx === -1 ? undefined : column[idx];
          moved.order = next ? ((prev?.order ?? next.order - 1) + next.order) / 2 : (prev?.order ?? 0) + 1;
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? moved : t)) }));
          if (statusId !== task.statusId) {
            const col = get().projects.find((p) => p.id === task.projectId)?.statuses.find((c) => c.id === statusId);
            log("moved", task.title, `to ${col?.name ?? statusId}`);
          }
          if (moved.completedAt && !task.completedAt) reward(moved);
        },
        duplicateTask: (id) => {
          const src = get().tasks.find((t) => t.id === id);
          if (!src) return;
          set((s) => ({
            tasks: [...s.tasks, { ...src, id: uid(), title: `${src.title} (copy)`, comments: [], order: src.order + 0.01, createdAt: now(), completedAt: undefined }],
          }));
        },
        deleteTask: (id) =>
          set((s) => ({
            tasks: s.tasks.filter((t) => t.id !== id),
            // no points for deleted tasks
            rewards: s.rewards.filter((r) => r.taskId !== id),
            openTaskId: s.openTaskId === id ? null : s.openTaskId,
          })),
        addComment: (taskId, body) => {
          set((s) => ({
            tasks: s.tasks.map((t) =>
              t.id === taskId ? { ...t, comments: [...t.comments, { id: uid(), authorId: ME, body, createdAt: now() }] } : t,
            ),
          }));
          log("commented on", get().tasks.find((t) => t.id === taskId)?.title ?? "");
        },
        addSubtask: (taskId, title) =>
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...t.subtasks, { id: uid(), title, done: false }] } : t)),
          })),
        toggleSubtask: (taskId, subtaskId) =>
          set((s) => ({
            tasks: s.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: t.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done } : st)) } : t,
            ),
          })),
        removeSubtask: (taskId, subtaskId) =>
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: t.subtasks.filter((st) => st.id !== subtaskId) } : t)),
          })),

        markAllRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
        setGamification: (on) => set({ gamificationEnabled: on }),
      };
    },
    {
      name: "project-hub",
      version: 1,
      skipHydration: true,
      partialize: (s) => ({
        seeded: s.seeded, projects: s.projects, tasks: s.tasks, activities: s.activities,
        notifications: s.notifications, rewards: s.rewards, goals: s.goals,
        gamificationEnabled: s.gamificationEnabled, activeProjectId: s.activeProjectId, hiddenWidgets: s.hiddenWidgets,
      }),
    },
  ),
);

export function countDoneSince(tasks: Task[], since: string) {
  return tasks.filter((t) => t.completedAt && dayOf(t.completedAt) >= since).length;
}
