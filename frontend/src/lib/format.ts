import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isThisYear,
  isValid,
  parseISO,
} from "date-fns";
import type { TaskPriority, TaskStatus, WorkspaceRole } from "../types/api";
import {
  PRIORITY_RANK,
  ROLE_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from "./constants";

export function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = typeof value === "string" ? parseISO(value) : value;
  return isValid(date) ? date : null;
}

export function formatDate(value?: string | null, fallback = "—"): string {
  const date = parseDate(value);
  return date ? format(date, "d MMM yyyy") : fallback;
}

export function formatShortDate(value?: string | null, fallback = "—"): string {
  const date = parseDate(value);
  if (!date) return fallback;
  return format(date, isThisYear(date) ? "d MMM" : "d MMM yyyy");
}

export function formatDateTime(value?: string | null, fallback = "—"): string {
  const date = parseDate(value);
  return date ? format(date, "d MMM yyyy, HH:mm") : fallback;
}

export function formatTime(value?: string | null): string {
  const date = parseDate(value);
  return date ? format(date, "HH:mm") : "—";
}

export function relativeTime(value?: string | null, fallback = "—"): string {
  const date = parseDate(value);
  if (!date) return fallback;
  const diff = Math.abs(Date.now() - date.getTime());
  if (diff < 45_000) return "just now";
  return formatDistanceToNowStrict(date, { addSuffix: true });
}

export function initials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstName(name?: string | null): string {
  if (!name) return "there";
  return name.trim().split(/\s+/)[0] || "there";
}

const AVATAR_COLORS = [
  ["#3d3027", "#f0b98d"],
  ["#28333b", "#9dc4dc"],
  ["#2c3630", "#a8ceb6"],
  ["#3a3038", "#d5b3d3"],
  ["#35322a", "#d9cba0"],
  ["#2b333a", "#aebfd4"],
  ["#3a2d2d", "#e0aaa3"],
  ["#2f3530", "#b6c9a2"],
] as const;

export function avatarColors(name?: string | null): { background: string; color: string } {
  const source = name ?? "";
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = (hash * 31 + source.charCodeAt(i)) % 997;
  }
  const [background, color] = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return { background, color };
}

export function percentage(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function formatHours(hours?: number | null): string {
  if (hours === null || hours === undefined) return "No completions yet";
  if (hours < 1) return "< 1 hour";
  if (hours < 24) return `${Math.round(hours * 10) / 10} hours`;
  const days = Math.round((hours / 24) * 10) / 10;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-GB").format(value);
}

export function dueLabel(dueDate?: string | null, status?: TaskStatus): string {
  const date = parseDate(dueDate);
  if (!date) return "No due date";
  if (status === "DONE") return format(date, "d MMM");
  const today = new Date();
  const days = differenceInCalendarDays(date, today);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "1 day overdue";
  if (days < 0) return `${Math.abs(days)} days overdue`;
  return `Due ${formatShortDate(dueDate)}`;
}

export function isOverdue(dueDate?: string | null, status?: TaskStatus): boolean {
  const date = parseDate(dueDate);
  if (!date || status === "DONE") return false;
  return date.getTime() < new Date().setHours(0, 0, 0, 0);
}

export function sortByPriority<T extends { priority: TaskPriority }>(items: T[]): T[] {
  return [...items].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
}

export function statusLabel(status: TaskStatus): string {
  return TASK_STATUS_META[status].label;
}

export function priorityLabel(priority: TaskPriority): string {
  return TASK_PRIORITY_META[priority].label;
}

export function roleLabel(role?: WorkspaceRole | null): string {
  return role ? ROLE_META[role].label : "Member";
}

export function humanize(value?: string | null): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1).trimEnd()}…` : value;
}

export function toDateInput(value?: string | null): string {
  const date = parseDate(value);
  return date ? format(date, "yyyy-MM-dd") : "";
}

export function fromDateInput(value: string): string | null {
  return value ? value : null;
}

export function workspacePath(
  workspace: { id: number; slug: string },
  suffix = "",
): string {
  return `/w/${workspace.slug}${suffix}`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function classNames(
  ...values: Array<string | false | null | undefined>
): string {
  return values.filter(Boolean).join(" ");
}
