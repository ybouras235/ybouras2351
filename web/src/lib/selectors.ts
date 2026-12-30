import { badges, dayOf, levels, localISO } from "./seed";
import type { Badge, Project, RewardEvent, Task } from "./types";

export const todayISO = () => localISO(new Date());

export function isDone(task: Task) {
  return !!task.completedAt;
}

export function isOverdue(task: Task) {
  return !isDone(task) && !!task.dueDate && task.dueDate < todayISO();
}

export function daysUntil(date: string) {
  const ms = new Date(date + "T00:00:00").getTime() - new Date(todayISO() + "T00:00:00").getTime();
  return Math.round(ms / 86_400_000);
}

export function dueLabel(date?: string) {
  if (!date) return null;
  const d = daysUntil(date);
  if (d < 0) return `${-d}d overdue`;
  if (d === 0) return "Due today";
  if (d === 1) return "Tomorrow";
  if (d < 7) return `${d} days left`;
  if (d < 14) return "1 week left";
  return `${Math.floor(d / 7)} weeks left`;
}

export function fmtDate(date?: string) {
  if (!date) return "—";
  return new Date(date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function projectProgress(project: Project, tasks: Task[]) {
  const mine = tasks.filter((t) => t.projectId === project.id);
  if (!mine.length) return 0;
  return Math.round((mine.filter(isDone).length / mine.length) * 100);
}

export function xpFor(userId: string, rewards: RewardEvent[]) {
  return rewards.filter((r) => r.userId === userId).reduce((a, r) => a + r.xp, 0);
}

export function levelFor(xp: number) {
  let idx = 0;
  levels.forEach((l, i) => {
    if (xp >= l.min) idx = i;
  });
  const cur = levels[idx];
  const next = levels[idx + 1];
  const pct = next ? Math.round(((xp - cur.min) / (next.min - cur.min)) * 100) : 100;
  return { level: cur.name, index: idx, next: next?.name, nextAt: next?.min, pct };
}

export function earnedBadges(userId: string, tasks: Task[]): (Badge & { earned: boolean; progress: string })[] {
  const done = tasks.filter((t) => isDone(t) && t.assigneeIds.includes(userId));
  const early = done.filter((t) => t.dueDate && dayOf(t.completedAt!) <= t.dueDate).length;
  const shared = done.filter((t) => t.assigneeIds.length > 1).length;
  const hard = done.filter((t) => t.priority === "urgent" || t.priority === "high").length;
  const projects = new Set(done.map((t) => t.projectId)).size;
  const rules: Record<string, [number, number]> = {
    "first-task": [done.length, 1],
    "fast-finisher": [early, 3],
    "team-player": [shared, 3],
    "problem-solver": [hard, 2],
    consistency: [done.length, 10],
    "project-hero": [projects, 3],
  };
  return badges.map((b) => {
    const [have, need] = rules[b.id];
    return { ...b, earned: have >= need, progress: `${Math.min(have, need)}/${need}` };
  });
}
