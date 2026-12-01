import { CalendarDays, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import type { TaskSummary } from "../types/api";
import { Avatar } from "./ui/Avatar";
import { LabelChip } from "./ui/Badge";
import { classNames, dueLabel, isOverdue, truncate } from "../lib/format";
import { TASK_PRIORITY_META } from "../lib/constants";

export function PriorityMeter({ priority }: { priority: TaskSummary["priority"] }) {
  const level = { LOW: 1, MEDIUM: 2, HIGH: 3, URGENT: 4 }[priority];
  return (
    <span
      className={classNames("priority-meter", `priority-meter--${priority.toLowerCase()}`)}
      title={`${TASK_PRIORITY_META[priority].label} priority`}
      aria-label={`${TASK_PRIORITY_META[priority].label} priority`}
    >
      {[1, 2, 3, 4].map((index) => (
        <i key={index} className={index <= level ? "is-on" : undefined} />
      ))}
    </span>
  );
}

export function TaskCard({
  task,
  workspaceSlug,
  overlay = false,
  className,
}: {
  task: TaskSummary;
  workspaceSlug: string;
  overlay?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <div className="task-card__top">
        <span className="task-card__key mono">{task.key}</span>
        <PriorityMeter priority={task.priority} />
      </div>
      <h3 className="task-card__title">{task.title}</h3>
      {task.labels.length > 0 ? (
        <div className="task-card__labels">
          {task.labels.slice(0, 2).map((label) => (
            <LabelChip key={label.id} name={label.name} color={label.color} />
          ))}
          {task.labels.length > 2 ? (
            <span className="label-chip label-chip--more">+{task.labels.length - 2}</span>
          ) : null}
        </div>
      ) : null}
      <div className="task-card__footer">
        <span className="task-card__assignee">
          <Avatar user={task.assignee} size="xs" />
          <span>{task.assignee ? truncate(task.assignee.displayName, 18) : "Unassigned"}</span>
        </span>
        <span className="task-card__signals">
          {task.dueDate ? (
            <span
              className={classNames(
                "task-card__due",
                isOverdue(task.dueDate, task.status) && "task-card__due--overdue",
              )}
            >
              <CalendarDays size={12} aria-hidden="true" />
              {dueLabel(task.dueDate, task.status)}
            </span>
          ) : null}
          {task.sprint ? (
            <span className="task-card__sprint" title={task.sprint.name}>
              <Timer size={11} aria-hidden="true" />
              {task.sprint.name.replace(/^Sprint\s+/i, "S")}
            </span>
          ) : null}
        </span>
      </div>
    </>
  );

  if (overlay) {
    return <div className={classNames("task-card", "task-card--overlay", className)}>{body}</div>;
  }

  return (
    <Link
      to={`/w/${workspaceSlug}/projects/${task.projectId}/tasks/${task.id}`}
      className={classNames("task-card", className)}
      aria-label={`${task.key}: ${task.title}`}
    >
      {body}
    </Link>
  );
}
