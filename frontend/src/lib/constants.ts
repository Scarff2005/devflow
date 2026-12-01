import type {
  ProjectStatus,
  SprintStatus,
  TaskPriority,
  TaskStatus,
  WorkspaceRole,
} from "../types/api";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info" | "violet";

interface Meta {
  label: string;
  tone: Tone;
  description?: string;
}

export const TASK_STATUS_ORDER: TaskStatus[] = [
  "BACKLOG",
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
  "BLOCKED",
];

export const TASK_STATUS_META: Record<TaskStatus, Meta> = {
  BACKLOG: { label: "Backlog", tone: "neutral", description: "Not scheduled yet" },
  TODO: { label: "To do", tone: "info", description: "Scheduled, not started" },
  IN_PROGRESS: { label: "In progress", tone: "accent", description: "Being worked on" },
  IN_REVIEW: { label: "In review", tone: "violet", description: "Awaiting review" },
  DONE: { label: "Done", tone: "success", description: "Completed" },
  BLOCKED: { label: "Blocked", tone: "danger", description: "Waiting on something" },
};

export const TASK_PRIORITY_ORDER: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export const TASK_PRIORITY_META: Record<TaskPriority, Meta> = {
  LOW: { label: "Low", tone: "neutral" },
  MEDIUM: { label: "Medium", tone: "info" },
  HIGH: { label: "High", tone: "warning" },
  URGENT: { label: "Urgent", tone: "danger" },
};

export const PROJECT_STATUS_META: Record<ProjectStatus, Meta> = {
  ACTIVE: { label: "Active", tone: "success" },
  ON_HOLD: { label: "On hold", tone: "warning" },
  COMPLETED: { label: "Completed", tone: "info" },
  ARCHIVED: { label: "Archived", tone: "neutral" },
};

export const SPRINT_STATUS_META: Record<SprintStatus, Meta> = {
  PLANNED: { label: "Planned", tone: "neutral" },
  ACTIVE: { label: "Active", tone: "success" },
  COMPLETED: { label: "Completed", tone: "info" },
};

export const ROLE_META: Record<WorkspaceRole, Meta> = {
  WORKSPACE_OWNER: { label: "Workspace owner", tone: "accent" },
  PROJECT_MANAGER: { label: "Project manager", tone: "violet" },
  DEVELOPER: { label: "Developer", tone: "info" },
};

export const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  BACKLOG: ["TODO", "IN_PROGRESS", "BLOCKED"],
  TODO: ["BACKLOG", "IN_PROGRESS", "BLOCKED"],
  IN_PROGRESS: ["TODO", "IN_REVIEW", "DONE", "BLOCKED"],
  IN_REVIEW: ["IN_PROGRESS", "DONE", "BLOCKED"],
  BLOCKED: ["BACKLOG", "TODO", "IN_PROGRESS"],
  DONE: ["IN_PROGRESS"],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return from === to || TASK_TRANSITIONS[from].includes(to);
}

export function isManager(role?: WorkspaceRole | null): boolean {
  return role === "WORKSPACE_OWNER" || role === "PROJECT_MANAGER";
}

export function isOwner(role?: WorkspaceRole | null): boolean {
  return role === "WORKSPACE_OWNER";
}

export const PRIORITY_RANK: Record<TaskPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export const TONE_COLOR: Record<Tone, string> = {
  neutral: "var(--text-faint)",
  accent: "var(--accent)",
  success: "var(--green)",
  warning: "var(--amber)",
  danger: "var(--red)",
  info: "var(--blue)",
  violet: "var(--violet)",
};
