import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  CheckCheck,
  CheckCircle2,
  GitMerge,
  Mail,
  MessageSquare,
  Play,
  UserPlus,
} from "lucide-react";
import { PageHeader, Pagination } from "../components/ui/Page";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { notificationApi } from "../lib/api";
import type { Notification, NotificationType } from "../types/api";
import { classNames, relativeTime } from "../lib/format";

const NOTIFICATION_META: Record<
  NotificationType,
  { icon: typeof Bell; tone: string; label: string }
> = {
  TASK_ASSIGNED: { icon: UserPlus, tone: "accent", label: "Assignment" },
  TASK_STATUS_CHANGED: { icon: ArrowRightLeft, tone: "info", label: "Status" },
  COMMENT_ADDED: { icon: MessageSquare, tone: "violet", label: "Comment" },
  PULL_REQUEST_MERGED: { icon: GitMerge, tone: "success", label: "Pull request" },
  SPRINT_STARTED: { icon: Play, tone: "success", label: "Sprint" },
  SPRINT_COMPLETED: { icon: CheckCircle2, tone: "info", label: "Sprint" },
  INVITATION: { icon: Mail, tone: "warning", label: "Invitation" },
  SYSTEM: { icon: Bell, tone: "neutral", label: "System" },
};

function NotificationRow({
  notification,
  onOpen,
  marking,
}: {
  notification: Notification;
  onOpen: (notification: Notification) => void;
  marking: boolean;
}) {
  const meta = NOTIFICATION_META[notification.type];
  const Icon = meta.icon;
  const content = (
    <>
      <span className={classNames("notification__icon", `notification__icon--${meta.tone}`)}>
        <Icon size={15} />
      </span>
      <span className="notification__body">
        <span className="notification__title">
          {notification.title}
          {!notification.read ? (
            <span className="notification__unread" aria-label="Unread" />
          ) : null}
        </span>
        <span className="notification__text">{notification.body}</span>
        <span className="notification__meta">
          <Badge tone="neutral">{meta.label}</Badge>
          {relativeTime(notification.createdAt)}
        </span>
      </span>
      {notification.link ? (
        <span className="notification__go" aria-hidden="true">
          <ArrowRight size={14} />
        </span>
      ) : null}
    </>
  );

  if (notification.link) {
    return (
      <button
        type="button"
        className={classNames(
          "notification",
          !notification.read && "notification--unread",
          marking && "notification--marking",
        )}
        onClick={() => onOpen(notification)}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={classNames("notification", !notification.read && "notification--unread")}>
      {content}
    </div>
  );
}

export function NotificationsPage() {
  useDocumentTitle("Notifications");
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(0);

  const query = useQuery({
    queryKey: ["notifications", "list", unreadOnly, page],
    queryFn: () => notificationApi.list(unreadOnly, page, 20),
  });
  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: notificationApi.unreadCount,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const markRead = useMutation({
    mutationFn: (notificationId: number) => notificationApi.markRead(notificationId),
    onSuccess: invalidate,
  });

  const markAll = useMutation({
    mutationFn: notificationApi.markAllRead,
    onSuccess: (result) => {
      invalidate();
      toast.success("Notifications cleared", result.message);
    },
  });

  const open = (notification: Notification) => {
    if (!notification.read) markRead.mutate(notification.id);
    if (notification.link) {
      navigate(notification.link);
    }
  };

  const unread = unreadQuery.data?.count ?? 0;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Assignments, comments, sprint changes and GitHub merges that concern you. Live updates arrive over a server-sent event stream."
        actions={
          <>
            <Badge tone={unread > 0 ? "accent" : "neutral"}>{unread} unread</Badge>
            <Button
              variant="secondary"
              icon={<CheckCheck size={15} />}
              onClick={() => markAll.mutate()}
              loading={markAll.isPending}
              disabled={unread === 0}
            >
              Mark all read
            </Button>
          </>
        }
      />

      <div className="segmented" role="tablist" aria-label="Notification filter">
        <button
          type="button"
          role="tab"
          aria-selected={!unreadOnly}
          className={classNames("segmented__item", !unreadOnly && "is-active")}
          onClick={() => {
            setUnreadOnly(false);
            setPage(0);
          }}
        >
          All
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={unreadOnly}
          className={classNames("segmented__item", unreadOnly && "is-active")}
          onClick={() => {
            setUnreadOnly(true);
            setPage(0);
          }}
        >
          Unread
          {unread > 0 ? <span className="segmented__count">{unread}</span> : null}
        </button>
      </div>

      <Card>
        {query.isPending ? (
          <PageSkeleton metrics={0} panels={1} />
        ) : query.isError ? (
          <ErrorState
            title="Could not load notifications"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.content.length === 0 ? (
          <EmptyState
            icon={<Bell size={20} />}
            title={unreadOnly ? "You are all caught up" : "No notifications yet"}
            description={
              unreadOnly
                ? "Unread notifications will appear here as the team works."
                : "Assignments, comments and GitHub merges will appear here."
            }
          />
        ) : (
          <ul className="notification-list">
            {query.data.content.map((notification) => (
              <li key={notification.id}>
                <NotificationRow
                  notification={notification}
                  onOpen={open}
                  marking={markRead.isPending && markRead.variables === notification.id}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {query.data ? (
        <Pagination
          page={query.data.page}
          totalPages={query.data.totalPages}
          totalElements={query.data.totalElements}
          onChange={setPage}
          noun="notifications"
        />
      ) : null}

      <p className="board-footnote">
        The stream carries a signal only. Every notification is stored in SQL Server and
        re-read after the signal, so a dropped connection never loses an update.
      </p>
    </div>
  );
}
