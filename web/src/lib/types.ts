export type Priority = "urgent" | "high" | "medium" | "low";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";

export interface User {
  id: string;
  name: string;
  role: string;
  color: string; // avatar background
}

export interface Team {
  id: string;
  name: string;
  stack: string;
  leaderId: string;
  memberIds: string[];
  color: string;
}

export interface StatusColumn {
  id: string;
  name: string;
  color: string;
  wipLimit?: number;
  done?: boolean;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  teamId: string;
  memberIds: string[];
  status: ProjectStatus;
  priority: Priority;
  color: string;
  icon: string;
  startDate: string; // ISO date
  dueDate: string;
  statuses: StatusColumn[];
  tags: string[];
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  statusId: string;
  priority: Priority;
  assigneeIds: string[];
  startDate?: string;
  dueDate?: string;
  estimateHours?: number;
  spentHours?: number;
  tags: string[];
  subtasks: Subtask[];
  comments: Comment[];
  attachments: number;
  order: number;
  createdAt: string;
  completedAt?: string;
}

export interface Activity {
  id: string;
  actorId: string;
  verb: string; // e.g. "moved", "created"
  target: string;
  detail?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface RewardEvent {
  id: string;
  userId: string;
  taskId: string;
  reason: string;
  xp: number;
  createdAt: string;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  emoji: string;
}

export interface TeamGoal {
  id: string;
  title: string;
  target: number;
  // counts tasks completed since this date
  since: string;
}
