import type { ReactNode } from "react";
import type {
  ProjectStatus,
  SprintStatus,
  TaskPriority,
  TaskStatus,
  WorkspaceRole,
} from "../../types/api";
import {
  PROJECT_STATUS_META,
  ROLE_META,
  SPRINT_STATUS_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  type Tone,
} from "../../lib/constants";
import { classNames } from "../../lib/format";

export function Badge({
  children,
  tone = "neutral",
  dot = false,
  mono = false,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span className={classNames("badge", `badge--${tone}`, mono && "badge--mono", className)}>
      {dot ? <span className="badge__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const meta = TASK_STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const meta = TASK_PRIORITY_META[priority];
  return (
    <span className={classNames("priority", `priority--${priority.toLowerCase()}`)}>
      <span className="priority__bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const meta = PROJECT_STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function SprintStatusBadge({ status }: { status: SprintStatus }) {
  const meta = SPRINT_STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function RoleBadge({ role }: { role: WorkspaceRole }) {
  const meta = ROLE_META[role];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <span className="label-chip" title={name}>
      <span className="label-chip__dot" style={{ background: color }} aria-hidden="true" />
      {name}
    </span>
  );
}
