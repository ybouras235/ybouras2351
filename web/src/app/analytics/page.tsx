"use client";

import { Download } from "lucide-react";
import { useStore } from "@/lib/store";
import { dayOf, teams, users } from "@/lib/seed";
import { isDone, isOverdue, projectProgress } from "@/lib/selectors";
import { Bars, Ring } from "@/components/charts";
import { Button, Card, CardTitle, Progress } from "@/components/ui";

export default function AnalyticsPage() {
  const { projects, tasks } = useStore();

  const weeks = Array.from({ length: 6 }).map((_, i) => {
    const end = new Date();
    end.setDate(end.getDate() - (5 - i) * 7);
    const start = new Date(end);
    start.setDate(end.getDate() - 7);
    const inRange = (d?: string) => !!d && new Date(d) > start && new Date(d) <= end;
    return {
      label: i === 5 ? "This wk" : `W-${5 - i}`,
      values: [tasks.filter((t) => inRange(t.createdAt)).length, tasks.filter((t) => inRange(t.completedAt)).length],
    };
  });

  const estimate = tasks.reduce((a, t) => a + (t.estimateHours ?? 0), 0);
  const spent = tasks.reduce((a, t) => a + (t.spentHours ?? 0), 0);

  const exportCsv = () => {
    const rows = [["Project", "Task", "Status", "Priority", "Assignees", "Due", "Estimate (h)", "Spent (h)"]];
    tasks.forEach((t) => {
      const p = projects.find((x) => x.id === t.projectId);
      rows.push([
        p?.name ?? "", t.title, p?.statuses.find((s) => s.id === t.statusId)?.name ?? t.statusId, t.priority,
        t.assigneeIds.map((id) => users.find((u) => u.id === id)?.name).join("; "), t.dueDate ?? "", String(t.estimateHours ?? ""), String(t.spentHours ?? ""),
      ]);
    });
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "project-hub-tasks.csv";
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-slate-900">Analytics</h1>
          <p className="text-sm text-slate-500">Built for steering the team as a whole, not for watching individuals.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Button>
          <Button variant="outline" onClick={() => window.print()}><Download size={15} /> PDF</Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle action={<div className="flex gap-3 text-[10px] text-slate-400"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ffb27a]" />Created</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#8A5BFF]" />Completed</span></div>}>
            Weekly throughput
          </CardTitle>
          <Bars data={weeks} height={200} />
        </Card>
        <Card>
          <CardTitle>Estimated vs. spent</CardTitle>
          <p className="text-[44px] font-normal leading-none tracking-[-2px]">{spent}h <span className="text-base font-normal text-slate-400">/ {estimate}h</span></p>
          <Progress value={(spent / Math.max(1, estimate)) * 100} className="mt-3" />
          <p className="mt-3 text-xs text-slate-500">{Math.round((spent / Math.max(1, estimate)) * 100)}% of the estimated effort used across all tasks.</p>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle>Projects</CardTitle>
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <thead className="text-xs text-slate-400">
                <tr><th className="pb-2 font-medium">Project</th><th className="pb-2 font-medium">Remaining</th><th className="pb-2 font-medium">Late</th><th className="pb-2 font-medium">On-time rate</th><th className="pb-2 text-right font-medium">Progress</th></tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const pt = tasks.filter((t) => t.projectId === p.id);
                  const done = pt.filter(isDone);
                  const onTime = done.filter((t) => !t.dueDate || dayOf(t.completedAt!) <= t.dueDate).length;
                  return (
                    <tr key={p.id} className="border-t border-slate-900/[.06]">
                      <td className="py-2.5 font-medium">{p.icon} {p.name}</td>
                      <td className="py-2.5">{pt.length - done.length}</td>
                      <td className="py-2.5 text-rose-500">{pt.filter(isOverdue).length}</td>
                      <td className="py-2.5">{done.length ? Math.round((onTime / done.length) * 100) + "%" : "—"}</td>
                      <td className="py-2"><div className="flex justify-end"><Ring value={projectProgress(p, tasks)} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardTitle>Team completion rate</CardTitle>
          <div className="space-y-4">
            {teams.map((t) => {
              const tt = tasks.filter((x) => projects.some((p) => p.teamId === t.id && p.id === x.projectId));
              const pct = tt.length ? Math.round((tt.filter(isDone).length / tt.length) * 100) : 0;
              return (
                <div key={t.id}>
                  <div className="mb-1 flex justify-between text-xs"><span className="font-medium">{t.name}</span><span className="text-slate-400">{pct}%</span></div>
                  <Progress value={pct} color={t.color} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
