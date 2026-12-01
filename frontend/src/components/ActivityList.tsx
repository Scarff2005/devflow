import {
  Activity,
  ArrowRightLeft,
  GitPullRequest,
  MessageSquare,
  Plus,
  Tag,
  Timer,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import type { ActivityItem } from "../types/api";
import { Avatar } from "./ui/Avatar";
import { relativeTime } from "../lib/format";

function iconFor(action: string): ReactNode {
  if (action.includes("COMMENT")) return <MessageSquare size={13} />;
  if (action.includes("STATUS")) return <ArrowRightLeft size={13} />;
  if (action.includes("SPRINT")) return <Timer size={13} />;
  if (action.includes("PULL") || action.includes("GITHUB") || action.includes("BRANCH"))
    return <GitPullRequest size={13} />;
  if (action.includes("MEMBER") || action.includes("INVIT")) return <Users size={13} />;
  if (action.includes("LABEL")) return <Tag size={13} />;
  if (action.includes("CREATED")) return <Plus size={13} />;
  return <Activity size={13} />;
}

function toneFor(action: string): string {
  if (action.includes("COMMENT")) return "info";
  if (action.includes("STATUS")) return "accent";
  if (action.includes("SPRINT")) return "violet";
  if (action.includes("PULL") || action.includes("GITHUB") || action.includes("BRANCH"))
    return "success";
  return "neutral";
}

export function ActivityList({
  items,
  workspaceSlug,
  emptyLabel = "No activity recorded yet.",
  showProject = false,
}: {
  items: ActivityItem[];
  workspaceSlug?: string;
  emptyLabel?: string;
  showProject?: boolean;
}) {
  if (items.length === 0) {
    return <p className="activity-list__empty">{emptyLabel}</p>;
  }

  return (
    <ol className="activity-list">
      {items.map((item) => {
        let to: string | null = null;
        if (workspaceSlug && item.projectId) {
          if (item.taskId) {
            to = `/w/${workspaceSlug}/projects/${item.projectId}/tasks/${item.taskId}`;
          } else if (item.action.includes("SPRINT")) {
            to = `/w/${workspaceSlug}/projects/${item.projectId}/sprints`;
          } else {
            to = `/w/${workspaceSlug}/projects/${item.projectId}`;
          }
        }
        const body = (
          <>
            <span className={`activity-list__icon activity-list__icon--${toneFor(item.action)}`}>
              {iconFor(item.action)}
            </span>
            <span className="activity-list__content">
              <span className="activity-list__summary">{item.summary}</span>
              <span className="activity-list__meta">
                {item.actor ? item.actor.displayName : "System"}
                {showProject && item.projectName ? ` · ${item.projectName}` : ""}
                {` · ${relativeTime(item.createdAt)}`}
              </span>
            </span>
          </>
        );
        return (
          <li key={item.id} className="activity-list__item">
            {to ? (
              <Link to={to} className="activity-list__link">
                {body}
              </Link>
            ) : (
              <div className="activity-list__link">{body}</div>
            )}
            {item.actor ? (
              <Avatar user={item.actor} size="xs" className="activity-list__avatar" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
