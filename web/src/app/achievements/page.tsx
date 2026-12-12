"use client";

import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";
import { useStore, countDoneSince, PRIORITY_XP, EARLY_BONUS } from "@/lib/store";
import { levels, ME } from "@/lib/seed";
import { earnedBadges, levelFor, timeAgo, xpFor } from "@/lib/selectors";
import { Card, CardTitle, EmptyState, cn } from "@/components/ui";

export default function AchievementsPage() {
  const { rewards, tasks, goals, gamificationEnabled } = useStore();

  if (!gamificationEnabled)
    return (
      <EmptyState
        emoji="🎮"
        title="Gamification is turned off"
        body="Your organization has disabled XP, badges and team goals."
        action={<Link className="text-sm font-medium text-indigo-600" href="/settings">Open settings</Link>}
      />
    );

  const xp = xpFor(ME, rewards);
  const lv = levelFor(xp);
  const badges = earnedBadges(ME, tasks);
  const history = rewards.filter((r) => r.userId === ME).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Achievements</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white lg:col-span-2">
          <div className="flex flex-wrap items-center gap-6">
            <div className="grid h-24 w-24 place-items-center rounded-3xl bg-white/15 text-5xl backdrop-blur">{["🌱", "🧭", "🛠️", "🎯", "🚀", "👑"][lv.index]}</div>
            <div className="flex-1">
              <p className="text-sm opacity-80">Level {lv.index + 1}</p>
              <p className="text-3xl font-semibold">{lv.level}</p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white transition-all" style={{ width: `${lv.pct}%` }} />
              </div>
              <p className="mt-2 text-sm opacity-90">{xp} XP {lv.nextAt ? `· ${lv.nextAt - xp} XP to ${lv.next}` : "· max level"}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {levels.map((l, i) => (
              <span key={l.name} className={cn("rounded-full px-3 py-1 text-xs", i <= lv.index ? "bg-white text-indigo-600" : "bg-white/15")}>{l.name}</span>
            ))}
          </div>
        </Card>

        <Card>
          <CardTitle>How XP works</CardTitle>
          <ul className="space-y-2 text-sm text-slate-600">
            {Object.entries(PRIORITY_XP).map(([p, v]) => (
              <li key={p} className="flex justify-between"><span>{p[0].toUpperCase() + p.slice(1)}-priority task done</span><b>+{v}</b></li>
            ))}
            <li className="flex justify-between"><span>Finished before due date</span><b>+{EARLY_BONUS}</b></li>
          </ul>
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            Fair play: each task pays once per person, deleted tasks pay nothing, and there is no public individual leaderboard.
          </p>
        </Card>
      </div>

      <Card>
        <CardTitle>Badges</CardTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {badges.map((b) => (
            <div key={b.id} className={cn("relative rounded-2xl border p-4 text-center transition", b.earned ? "border-indigo-100 bg-indigo-50/50" : "border-slate-100 bg-slate-50/50")}>
              {!b.earned && <Lock size={12} className="absolute right-3 top-3 text-slate-300" />}
              <div className={cn("text-3xl", !b.earned && "opacity-30 grayscale")}>{b.emoji}</div>
              <p className="mt-2 text-sm font-semibold">{b.name}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">{b.description}</p>
              <p className={cn("mt-2 text-[11px] font-medium", b.earned ? "text-indigo-600" : "text-slate-400")}>{b.earned ? "Unlocked" : b.progress}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Team goals</CardTitle>
          {goals.map((g) => {
            const have = countDoneSince(tasks, g.since);
            return (
              <div key={g.id}>
                <div className="flex justify-between text-sm"><span className="font-medium">{g.title}</span><span className="text-slate-500">{Math.min(have, g.target)} / {g.target}</span></div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${Math.min(100, (have / g.target) * 100)}%` }} />
                </div>
                {have >= g.target && <p className="mt-2 flex items-center gap-1 text-xs font-medium text-emerald-600"><Sparkles size={13} /> Reached — collective badge unlocked</p>}
              </div>
            );
          })}
        </Card>
        <Card>
          <CardTitle>XP history</CardTitle>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {history.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl px-2 py-1.5 text-sm hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="truncate">{tasks.find((t) => t.id === r.taskId)?.title ?? "Task"}</p>
                  <p className="text-[11px] text-slate-400">{r.reason} · {timeAgo(r.createdAt)}</p>
                </div>
                <span className="font-semibold text-emerald-600">+{r.xp}</span>
              </div>
            ))}
            {!history.length && <p className="text-sm text-slate-400">Complete a task to earn your first XP.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
