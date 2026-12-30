import type {
  Activity,
  Badge,
  Notification,
  Project,
  StatusColumn,
  Task,
  Team,
  TeamGoal,
  User,
} from "./types";

/** Local calendar date as yyyy-mm-dd. */
export function localISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local calendar day of an ISO timestamp. */
export const dayOf = (ts: string) => localISO(new Date(ts));

/** yyyy-mm-dd offset from today. Only call on the client. */
export function dayOffset(days: number, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return localISO(d);
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600_000).toISOString();
}

export const ME = "u1";

export const users: User[] = [
  { id: "u1", name: "Jamie Collins", role: "Project Manager", color: "#6366F1" },
  { id: "u2", name: "Sadia Rahman", role: "UI Specialist", color: "#F97362" },
  { id: "u3", name: "Hasibul Karim", role: "Product Lead", color: "#10B981" },
  { id: "u4", name: "Mahmud Hasan", role: "Customer Manager", color: "#F59E0B" },
  { id: "u5", name: "Nishat Rana", role: "Backend Engineer", color: "#8B5CF6" },
  { id: "u6", name: "Tareq Amin", role: "Frontend Engineer", color: "#0EA5E9" },
  { id: "u7", name: "Jannat Faria", role: "Marketing Lead", color: "#EC4899" },
];

export const teams: Team[] = [
  { id: "t1", name: "UX Design Crew", stack: "Figma", leaderId: "u2", memberIds: ["u2", "u3", "u6"], color: "#6366F1" },
  { id: "t2", name: "Backend Devs", stack: "NestJS · PostgreSQL", leaderId: "u5", memberIds: ["u5", "u1", "u3"], color: "#10B981" },
  { id: "t3", name: "Marketing Squad", stack: "Google Ads", leaderId: "u7", memberIds: ["u7", "u4"], color: "#F59E0B" },
  { id: "t4", name: "Frontend Builders", stack: "Next.js · React", leaderId: "u6", memberIds: ["u6", "u2", "u1", "u5"], color: "#F97362" },
];

export function defaultStatuses(): StatusColumn[] {
  return [
    { id: "backlog", name: "Backlog", color: "#94A3B8" },
    { id: "todo", name: "To Do", color: "#6366F1" },
    { id: "progress", name: "In Progress", color: "#F59E0B", wipLimit: 4 },
    { id: "review", name: "In Review", color: "#8B5CF6", wipLimit: 3 },
    { id: "done", name: "Done", color: "#10B981", done: true },
  ];
}

export const badges: Badge[] = [
  { id: "first-task", name: "First Task", description: "Complete your first task", emoji: "🎯" },
  { id: "fast-finisher", name: "Fast Finisher", description: "Finish 3 tasks before their due date", emoji: "⚡" },
  { id: "team-player", name: "Team Player", description: "Complete 3 shared tasks", emoji: "🤝" },
  { id: "problem-solver", name: "Problem Solver", description: "Close 2 urgent or high-priority tasks", emoji: "🧩" },
  { id: "consistency", name: "Consistency Master", description: "Complete 10 tasks", emoji: "📅" },
  { id: "project-hero", name: "Project Hero", description: "Contribute to 3 different projects", emoji: "🦸" },
];

export const levels = [
  { name: "Beginner", min: 0 },
  { name: "Explorer", min: 100 },
  { name: "Contributor", min: 300 },
  { name: "Specialist", min: 600 },
  { name: "Expert", min: 1000 },
  { name: "Master", min: 1600 },
];

export interface SeedData {
  projects: Project[];
  tasks: Task[];
  activities: Activity[];
  notifications: Notification[];
  goals: TeamGoal[];
}

export function buildSeed(): SeedData {
  const projects: Project[] = [
    {
      id: "p1", name: "Food Delivery App", description: "Customer & courier apps for a food delivery startup.",
      ownerId: "u1", teamId: "t4", memberIds: ["u1", "u2", "u5", "u6"], status: "active", priority: "high",
      color: "#6366F1", icon: "🍔", startDate: dayOffset(-30), dueDate: dayOffset(25), statuses: defaultStatuses(), tags: ["mobile", "client"],
    },
    {
      id: "p2", name: "Nova E-Commerce Platform", description: "Headless storefront with a new checkout flow.",
      ownerId: "u3", teamId: "t2", memberIds: ["u3", "u5", "u1"], status: "active", priority: "medium",
      color: "#10B981", icon: "🛒", startDate: dayOffset(-60), dueDate: dayOffset(10), statuses: defaultStatuses(), tags: ["web"],
    },
    {
      id: "p3", name: "Brand Identity Revamp", description: "New logo, typography and design system.",
      ownerId: "u2", teamId: "t1", memberIds: ["u2", "u6", "u7"], status: "active", priority: "high",
      color: "#F97362", icon: "🎨", startDate: dayOffset(-20), dueDate: dayOffset(-2), statuses: defaultStatuses(), tags: ["design"],
    },
    {
      id: "p4", name: "Q1 Growth Campaign", description: "Paid acquisition and content plan for Q1.",
      ownerId: "u7", teamId: "t3", memberIds: ["u7", "u4"], status: "planning", priority: "low",
      color: "#F59E0B", icon: "📣", startDate: dayOffset(5), dueDate: dayOffset(60), statuses: defaultStatuses(), tags: ["marketing"],
    },
  ];

  let n = 0;
  const t = (
    projectId: string, title: string, statusId: string, priority: Task["priority"], assigneeIds: string[],
    due: number | undefined, extra: Partial<Task> = {},
  ): Task => ({
    id: `k${++n}`, projectId, title, description: "", statusId, priority, assigneeIds,
    startDate: due !== undefined ? dayOffset(due - 5) : undefined,
    dueDate: due !== undefined ? dayOffset(due) : undefined,
    tags: [], subtasks: [], comments: [], attachments: 0, order: n, createdAt: hoursAgo(((n * 37) % 150) + 2),
    estimateHours: 4 + (n % 5) * 2, spentHours: statusId === "done" ? 4 + (n % 4) * 2 : n % 3,
    completedAt: statusId === "done" ? new Date(`${dayOffset((due ?? 0) - 1)}T15:00:00`).toISOString() : undefined,
    ...extra,
  });

  const tasks: Task[] = [
    t("p1", "UI/UX design in the age of AI", "todo", "high", ["u2", "u6"], 3, {
      description: "Explore how AI-assisted flows change our onboarding screens.",
      subtasks: [
        { id: "s1", title: "Moodboard", done: true },
        { id: "s2", title: "Typography", done: false },
        { id: "s3", title: "Logo exploration", done: false },
      ],
      comments: [{ id: "c1", authorId: "u2", body: "Could you review the updated design?", createdAt: hoursAgo(5) }],
      attachments: 2, tags: ["design"],
    }),
    t("p1", "Responsive website for 23 more clients", "todo", "medium", ["u6", "u1", "u5"], 8, { attachments: 1 }),
    t("p1", "Blog copywriting", "backlog", "low", ["u7"], 14),
    t("p1", "Courier tracking map", "backlog", "medium", ["u5"], 20),
    t("p1", "Machine-learning ETA prediction", "progress", "urgent", ["u5", "u3"], 1, {
      subtasks: [{ id: "s4", title: "Collect data", done: true }, { id: "s5", title: "Train model", done: false }],
    }),
    t("p1", "Checkout payment providers", "progress", "high", ["u1"], -1),
    t("p1", "Restaurant onboarding flow", "review", "medium", ["u2"], 2, {
      comments: [{ id: "c2", authorId: "u1", body: "Looks great, @Sadia can we add an empty state?", createdAt: hoursAgo(8) }],
    }),
    t("p1", "User flow confirmation for fintech app", "done", "high", ["u1", "u2"], -3),
    t("p1", "Write a few articles for the blog", "done", "low", ["u7"], -6),
    t("p1", "Push notifications setup", "done", "medium", ["u5"], -2),
    t("p2", "Product catalogue API", "progress", "high", ["u5"], 4),
    t("p2", "Cart & checkout UI", "todo", "high", ["u6"], 6),
    t("p2", "Stripe webhook verification", "review", "urgent", ["u5", "u1"], 0),
    t("p2", "Search indexing", "backlog", "medium", ["u3"], 15),
    t("p2", "Order emails", "done", "low", ["u4"], -4),
    t("p3", "Logo final files", "progress", "high", ["u2"], -2),
    t("p3", "Typography scale", "done", "medium", ["u6"], -8),
    t("p3", "Brand guidelines PDF", "todo", "medium", ["u2", "u7"], 1),
    t("p4", "Audience research", "todo", "medium", ["u7"], 9),
    t("p4", "Ad creatives v1", "backlog", "low", ["u4", "u7"], 18),
  ];

  const activities: Activity[] = [
    { id: "a1", actorId: "u2", verb: "commented on", target: "UI/UX design in the age of AI", createdAt: hoursAgo(5) },
    { id: "a2", actorId: "u5", verb: "moved", target: "Stripe webhook verification", detail: "to In Review", createdAt: hoursAgo(7) },
    { id: "a3", actorId: "u1", verb: "created", target: "Checkout payment providers", createdAt: hoursAgo(20) },
    { id: "a4", actorId: "u7", verb: "completed", target: "Write a few articles for the blog", createdAt: hoursAgo(30) },
  ];

  const notifications: Notification[] = [
    { id: "n1", title: "You were mentioned", body: "Jamie mentioned you on “Restaurant onboarding flow”.", read: false, createdAt: hoursAgo(8) },
    { id: "n2", title: "Deadline tomorrow", body: "“Machine-learning ETA prediction” is due tomorrow.", read: false, createdAt: hoursAgo(12) },
    { id: "n3", title: "Goal progress", body: "The team is 70% of the way to this week's goal.", read: true, createdAt: hoursAgo(40) },
  ];

  const goals: TeamGoal[] = [{ id: "g1", title: "Finish 12 tasks this week", target: 12, since: dayOffset(-7) }];

  return { projects, tasks, activities, notifications, goals };
}
