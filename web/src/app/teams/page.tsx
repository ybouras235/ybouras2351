"use client";

import Link from "next/link";
import { Crown } from "lucide-react";
import { useStore } from "@/lib/store";
import { teams, users } from "@/lib/seed";
import { isDone, isOverdue, projectProgress } from "@/lib/selectors";
import { Avatar, Card, Progress, cn } from "@/components/ui";

export default function TeamsPage() {
  const { projects, tasks, setActiveProject } = useStore();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-slate-900">Teams</h1>
        <p className="text-sm text-slate-500">Who works on what, and how loaded each person is.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {teams.map((t) => {
          const teamProjects = projects.filter((p) => p.teamId === t.id && p.status !== "archived");
          const teamTasks = tasks.filter((x) => teamProjects.some((p) => p.id === x.projectId));
          const blocked = teamTasks.filter(isOverdue).length;
          return (
            <Card key={t.id}>
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-full text-lg font-semibold text-white shadow-[inset_0_1.5px_1px_rgba(255,255,255,.6)]" style={{ background: t.color }}>{t.name[0]}</span>
                <div className="flex-1">
                  <p className="font-semibold">{t.name}</p>
                  <p className="text-xs text-slate-400">{t.stack}</p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <p><b className="text-slate-800">{teamTasks.filter(isDone).length}</b>/{teamTasks.length} done</p>
                  {blocked > 0 && <p className="text-rose-500">{blocked} overdue</p>}
                </div>
              </div>

              <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wide text-slate-400">Members & workload</p>
              <div className="space-y-2.5">
                {t.memberIds.map((id) => {
                  const u = users.find((x) => x.id === id)!;
                  const load = tasks.filter((x) => !isDone(x) && x.assigneeIds.includes(id)).length;
                  return (
                    <div key={id} className="flex items-center gap-3">
                      <Avatar userId={id} size={30} ring={false} />
                      <div className="w-36 min-w-0">
                        <p className="flex items-center gap-1 truncate text-sm font-medium">
                          {u.name}
                          {t.leaderId === id && <Crown size={12} className="text-amber-500" aria-label="Team leader" />}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">{u.role}</p>
                      </div>
                      <Progress value={(load / 6) * 100} color={load > 4 ? "#F97362" : t.color} />
                      <span className={cn("w-14 text-right text-xs", load > 4 ? "text-rose-500" : "text-slate-500")}>{load} open</span>
                    </div>
                  );
                })}
              </div>

              <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wide text-slate-400">Projects</p>
              <div className="flex flex-wrap gap-2">
                {teamProjects.map((p) => (
                  <Link key={p.id} href="/board" onClick={() => setActiveProject(p.id)} className="btn btn-glass flex items-center gap-2 px-3 py-1.5 text-xs">
                    {p.icon} {p.name} <span className="font-mono text-slate-400">{projectProgress(p, tasks)}%</span>
                  </Link>
                ))}
                {!teamProjects.length && <span className="text-xs text-slate-400">No active projects</span>}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
