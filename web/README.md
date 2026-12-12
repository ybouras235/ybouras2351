# Project Hub — web (MVP front-end)

Front-end prototype of **Project Hub**, the SaaS project & task management platform described in the functional spec.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Zustand · dnd-kit · lucide-react.

## Run

```bash
cd web
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
```

Data is a seeded demo workspace stored in the browser (localStorage). Reset it from **Settings → Reset demo data**.

## What is implemented

| Spec section | Screen | Notes |
|---|---|---|
| §7 Dashboard | `/` | Stats, team cards, project summary, overall-progress gauge, my tasks, upcoming deadlines, weekly productivity, team activity, team goal, workload. Widgets can be shown or hidden (**Customize**). |
| §8 Projects | `/projects` | Create (modal with validation), status change, duplicate, archive, delete with confirmation, progress. |
| §9–10 Tasks & Kanban | `/board` | Drag & drop between and within columns (mouse, touch, keyboard), quick add, custom columns, configurable WIP limits (column turns red when exceeded), filters by text, assignee, priority and date, overdue flags, List view with inline status change. |
| §9 Task details | drawer | Status, multiple assignees, dates, priority, time spent/estimate, description (250 chars), subtasks checklist, comments with @mentions, duplicate, delete. |
| §11 Teams | `/teams` | Members, leader, per-person workload, linked projects. |
| §13 Calendar | `/calendar` | Month/week views, project filter, drag a task to another day to reschedule, overload warning (3+ tasks due the same day for one person). |
| §14 Gamification | `/achievements` | XP by priority + early-finish bonus, 6 levels, 6 badges, team goal with a celebration animation, XP history. Anti-abuse: one payout per task per person, deleted tasks lose their XP, no individual leaderboard, can be switched off org-wide in Settings. |
| §15 Analytics | `/analytics` | Weekly throughput, estimated vs spent time, per-project and per-team rates, CSV export, PDF via print. |
| §19 PWA / responsive | — | Web manifest, mobile bottom navigation, horizontally snapping Kanban on phones. |

## Not in this MVP (next phases)

Backend (NestJS + Prisma + PostgreSQL + Redis), authentication and onboarding, multi-tenant organizations/workspaces and RBAC, real-time Socket.IO, email/push notifications, billing, super-admin back-office. `src/lib/store.ts` holds all mutations in one place so it can be swapped for API calls (TanStack Query) once the REST API in spec §22 exists.

## Structure

```
src/
  app/            one folder per screen (page.tsx)
  components/     shell (sidebar, top bar, notifications, toasts), task drawer, UI primitives, charts
  lib/            types.ts (data model), seed.ts (demo data), store.ts (state & business rules), selectors.ts
```
