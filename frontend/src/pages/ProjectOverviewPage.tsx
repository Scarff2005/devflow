import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  CircleDot,
  GitPullRequest,
  Layers,
  ListTodo,
  Pencil,
  Plus,
  Target,
  Timer,
  Users,
} from "lucide-react";
import { PageHeader, KeyChip, MetaItem } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { Card, CardHeader, MetricCard } from "../components/ui/Card";
import { Badge, ProjectStatusBadge, LabelChip } from "../components/ui/Badge";
import { Avatar, AvatarStack } from "../components/ui/Avatar";
import { BarList, DonutChart, ProgressBar } from "../components/ui/Charts";
import { ActivityList } from "../components/ActivityList";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { githubApi, projectApi, taskApi } from "../lib/api";
import {
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
} from "../lib/constants";
import {
  formatDate,
  formatShortDate,
  percentage,
  relativeTime,
  statusLabel,
} from "../lib/format";

export function ProjectOverviewPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { workspace, canManage, members } = useWorkspace();
  const projectQuery = useProject(workspace.id, id);
  const boardQuery = useQuery({
    queryKey: ["board", workspace.id, id],
    queryFn: () => taskApi.board(workspace.id, id),
    enabled: Boolean(id),
  });
  const activityQuery = useQuery({
    queryKey: ["project-activity", workspace.id, id],
    queryFn: () => projectApi.activity(workspace.id, id, 0, 10),
    enabled: Boolean(id),
  });
  const pullRequestsQuery = useQuery({
    queryKey: ["project-pull-requests", workspace.id, id],
    queryFn: () => githubApi.projectPullRequests(workspace.id, id),
    enabled: Boolean(id),
  });

  const project = projectQuery.data?.project;
  useDocumentTitle(project?.name ?? "Project");

  if (projectQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={4} panels={2} />
      </div>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Project not found"
          error={projectQuery.error ?? new Error("This project does not exist in this workspace.")}
          onRetry={() => void projectQuery.refetch()}
        />
        <Link to={`/w/${workspace.slug}/projects`} className="text-link">
          Back to projects
        </Link>
      </div>
    );
  }

  const detail = projectQuery.data;
  const board = boardQuery.data ?? [];
  const done = project.doneCount;
  const progress = percentage(done, project.taskCount);
  const blocked = board.filter((task) => task.status === "BLOCKED").length;
  const activeSprintMembers = members.length;
  const statusData = TASK_STATUS_ORDER.map((status) => ({
    label: statusLabel(status),
    value: board.filter((task) => task.status === status).length,
    tone: TASK_STATUS_META[status].tone,
  }));
  const priorityData = TASK_PRIORITY_ORDER.map((priority) => ({
    label: TASK_PRIORITY_META[priority].label,
    value: board.filter((task) => task.priority === priority).length,
    tone: TASK_PRIORITY_META[priority].tone,
  }));
  const isClosed = project.status === "ARCHIVED" || project.status === "COMPLETED";

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{project.key}</KeyChip>
            <ProjectStatusBadge status={project.status} />
            <span className="page-head__divider" aria-hidden="true" />
            <span className="mono">Updated {relativeTime(project.updatedAt)}</span>
          </>
        }
        title={project.name}
        description={project.description || "No project brief has been written yet."}
        meta={
          <>
            <MetaItem icon={<Avatar user={project.owner} size="xs" />} label="Owner">
              {project.owner.displayName}
            </MetaItem>
            <MetaItem icon={<CalendarDays size={13} />} label="Timeline">
              {formatDate(project.startDate)} → {formatDate(project.dueDate)}
            </MetaItem>
            <MetaItem icon={<Users size={13} />} label="Team">
              {project.memberCount} on project · {activeSprintMembers} in workspace
            </MetaItem>
          </>
        }
        actions={
          <>
            {canManage ? (
              <Link
                to={`/w/${workspace.slug}/projects/${project.id}/settings`}
                className="btn btn--secondary"
              >
                <Pencil size={14} />
                <span>Edit project</span>
              </Link>
            ) : null}
            <Link
              to={`/w/${workspace.slug}/projects/${project.id}/board`}
              className="btn btn--secondary"
            >
              <ListTodo size={15} />
              <span>Board</span>
            </Link>
            {!isClosed ? (
              <Link
                to={`/w/${workspace.slug}/projects/${project.id}/tasks/new`}
                className="btn btn--primary"
              >
                <Plus size={15} />
                <span>New task</span>
              </Link>
            ) : null}
          </>
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      <div className="metric-grid">
        <MetricCard
          label="Total tasks"
          value={project.taskCount}
          hint={`${board.filter((task) => task.status === "IN_PROGRESS").length} in progress`}
          icon={<Layers size={16} />}
          tone="info"
        />
        <MetricCard
          label="Completed"
          value={done}
          hint={`${progress}% of the project`}
          icon={<Target size={16} />}
          tone="success"
        />
        <MetricCard
          label="Blocked"
          value={blocked}
          hint={blocked > 0 ? "Needs attention" : "Nothing blocked"}
          icon={<CircleDot size={16} />}
          tone={blocked > 0 ? "danger" : "neutral"}
        />
        <MetricCard
          label="Team"
          value={project.memberCount}
          hint={`${detail.labels.length} labels configured`}
          icon={<Users size={16} />}
          tone="accent"
        />
      </div>

      <div className="split split--sidebar">
        <Card>
          <CardHeader
            eyebrow="Delivery shape"
            title="Work distribution"
            description="Live status and priority mix across this project's board."
          />
          {board.length === 0 ? (
            <EmptyState
              icon={<ListTodo size={20} />}
              title="The board is empty"
              description="Create the first task to start shaping delivery."
              action={
                isClosed ? null : (
                  <Link
                    to={`/w/${workspace.slug}/projects/${project.id}/tasks/new`}
                    className="btn btn--primary btn--sm"
                  >
                    <Plus size={14} />
                    New task
                  </Link>
                )
              }
            />
          ) : (
            <div className="overview-charts">
              <DonutChart data={statusData} centerLabel="tasks" />
              <div className="overview-charts__bars">
                <span className="eyebrow">By priority</span>
                <BarList items={priorityData} />
              </div>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader eyebrow="Project brief" title="At a glance" />
          <div className="brief">
            <div className="brief__progress">
              <ProgressBar value={progress} tone={progress === 100 ? "success" : "accent"} />
              <span className="mono">{progress}% complete</span>
            </div>
            <dl className="definition-list">
              <div>
                <dt>Owner</dt>
                <dd className="definition-list__owner">
                  <Avatar user={project.owner} size="xs" />
                  {project.owner.displayName}
                </dd>
              </div>
              <div>
                <dt>Started</dt>
                <dd>{formatDate(project.startDate)}</dd>
              </div>
              <div>
                <dt>Due</dt>
                <dd>{formatDate(project.dueDate)}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatShortDate(project.updatedAt)}</dd>
              </div>
            </dl>
            <div className="brief__labels">
              <span className="eyebrow">Labels</span>
              <div className="chip-row">
                {detail.labels.length === 0 ? (
                  <span className="muted-text">No labels yet.</span>
                ) : (
                  detail.labels.map((label) => (
                    <LabelChip key={label.id} name={label.name} color={label.color} />
                  ))
                )}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="split">
        <Card>
          <CardHeader
            eyebrow="Review trail"
            title="Recent pull requests"
            action={
              <Link to={`/w/${workspace.slug}/github`} className="text-link">
                Repositories <ArrowRight size={13} />
              </Link>
            }
          />
          {pullRequestsQuery.isPending ? (
            <div className="loading-block">Loading pull requests…</div>
          ) : (pullRequestsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<GitPullRequest size={18} />}
              title="No pull requests linked"
              description="Connect a repository and reference task keys in branch or PR titles."
              compact
            />
          ) : (
            <ul className="pr-list">
              {(pullRequestsQuery.data ?? []).slice(0, 6).map((pullRequest) => (
                <li key={pullRequest.id}>
                  <Link
                    to={
                      pullRequest.taskId
                        ? `/w/${workspace.slug}/projects/${project.id}/tasks/${pullRequest.taskId}`
                        : `/w/${workspace.slug}/github/repositories/${pullRequest.repositoryId}`
                    }
                    className="pr-row"
                  >
                    <span className={`pr-state pr-state--${pullRequest.state.toLowerCase()}`}>
                      <GitPullRequest size={13} />
                    </span>
                    <span className="pr-row__body">
                      <span className="pr-row__title">
                        #{pullRequest.number} {pullRequest.title}
                      </span>
                      <span className="pr-row__meta">
                        {pullRequest.repositoryFullName} · {pullRequest.authorLogin} · updated{" "}
                        {relativeTime(pullRequest.updatedAt)}
                      </span>
                    </span>
                    <Badge
                      tone={
                        pullRequest.state === "MERGED"
                          ? "success"
                          : pullRequest.state === "CLOSED"
                            ? "neutral"
                            : "info"
                      }
                    >
                      {pullRequest.state.toLowerCase()}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            eyebrow="Change log"
            title="Project activity"
            action={<Timer size={14} className="muted-text" />}
          />
          {activityQuery.isPending ? (
            <div className="loading-block">Loading activity…</div>
          ) : activityQuery.isError ? (
            <ErrorState error={activityQuery.error} onRetry={() => void activityQuery.refetch()} />
          ) : (
            <ActivityList
              items={activityQuery.data?.content ?? []}
              workspaceSlug={workspace.slug}
            />
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          eyebrow="People"
          title="Project team"
          description="Everyone in the workspace can view this project; project members are highlighted in summaries."
          action={
            canManage ? (
              <Link
                to={`/w/${workspace.slug}/projects/${project.id}/settings`}
                className="text-link"
              >
                Manage members <ArrowRight size={13} />
              </Link>
            ) : null
          }
        />
        {detail.members.length === 0 ? (
          <EmptyState
            icon={<Users size={18} />}
            title="No project members"
            description="The project owner is added automatically when the project is created."
            compact
          />
        ) : (
          <ul className="member-grid">
            {detail.members.map((member) => (
              <li key={member.id} className="member-card">
                <Avatar user={member.user} size="md" />
                <div>
                  <strong>{member.user.displayName}</strong>
                  <span>{member.user.jobTitle || member.user.email}</span>
                </div>
                <AvatarStack users={[member.user]} max={1} size="xs" />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
