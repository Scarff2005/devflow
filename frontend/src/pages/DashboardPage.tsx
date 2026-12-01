import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleSlash,
  FolderKanban,
  GitPullRequest,
  ListTodo,
  Plus,
  Timer,
  TriangleAlert,
  Users,
} from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { Card, CardHeader, MetricCard } from "../components/ui/Card";
import { Badge, StatusBadge } from "../components/ui/Badge";
import { ProgressBar, CompletionRing, DonutChart, BarList } from "../components/ui/Charts";
import { ActivityList } from "../components/ActivityList";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useSession } from "../context/SessionContext";
import { useDocumentTitle } from "../lib/hooks";
import { analyticsApi } from "../lib/api";
import {
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
} from "../lib/constants";
import {
  dueLabel,
  firstName,
  formatShortDate,
  percentage,
  relativeTime,
  statusLabel,
} from "../lib/format";

export function DashboardPage() {
  useDocumentTitle("Dashboard");
  const { workspace, projects, projectsLoading } = useWorkspace();
  const { user } = useSession();
  const dashboardQuery = useQuery({
    queryKey: ["dashboard", workspace.id],
    queryFn: () => analyticsApi.dashboard(workspace.id),
  });

  const data = dashboardQuery.data;
  const activeProject =
    projects.find((project) => project.status === "ACTIVE") ?? projects[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const completion = data ? percentage(data.completedTasks, data.totalTasks) : 0;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={<span className="mono">{format(new Date(), "EEEE d MMMM yyyy")}</span>}
        title={`${greeting}, ${firstName(user?.displayName)}`}
        description={
          data
            ? `${data.openTasks} open ${data.openTasks === 1 ? "task" : "tasks"} across ${data.totalProjects} ${data.totalProjects === 1 ? "project" : "projects"}. ${data.completedLast7Days} completed in the last seven days.`
            : "A live view of delivery across your workspace."
        }
        actions={
          <>
            {activeProject ? (
              <Link
                to={`/w/${workspace.slug}/projects/${activeProject.id}/board`}
                className="btn btn--secondary"
              >
                <ListTodo size={15} />
                <span>Open board</span>
              </Link>
            ) : null}
            {activeProject ? (
              <Link
                to={`/w/${workspace.slug}/projects/${activeProject.id}/tasks/new`}
                className="btn btn--primary"
              >
                <Plus size={15} />
                <span>New task</span>
              </Link>
            ) : null}
          </>
        }
      />

      {dashboardQuery.isPending ? <PageSkeleton metrics={4} panels={2} /> : null}

      {dashboardQuery.isError ? (
        <ErrorState
          title="Could not load the dashboard"
          error={dashboardQuery.error}
          onRetry={() => void dashboardQuery.refetch()}
        />
      ) : null}

      {data ? (
        <>
          <div className="metric-grid">
            <MetricCard
              label="Active projects"
              value={data.totalProjects}
              hint={`${data.activeSprints.length} active ${data.activeSprints.length === 1 ? "sprint" : "sprints"}`}
              icon={<FolderKanban size={16} />}
              tone="accent"
              footer={
                projects.length > 0 ? (
                  <Link to={`/w/${workspace.slug}/projects`} className="metric__link">
                    Browse projects <ArrowRight size={12} />
                  </Link>
                ) : null
              }
            />
            <MetricCard
              label="Open tasks"
              value={data.openTasks}
              hint={`${data.totalTasks} total · ${data.completedTasks} completed`}
              icon={<ListTodo size={16} />}
              tone="info"
            />
            <MetricCard
              label="Completed · 7 days"
              value={data.completedLast7Days}
              hint={`${completion}% overall completion`}
              icon={<CheckCircle2 size={16} />}
              tone="success"
            />
            <MetricCard
              label="Blocked"
              value={data.blockedTasks}
              hint={
                data.overdueTasks > 0
                  ? `${data.overdueTasks} overdue ${data.overdueTasks === 1 ? "task" : "tasks"}`
                  : "No overdue tasks"
              }
              icon={data.blockedTasks > 0 ? <TriangleAlert size={16} /> : <CircleSlash size={16} />}
              tone={data.blockedTasks > 0 ? "danger" : "neutral"}
            />
          </div>

          <div className="split split--sidebar">
            <Card>
              <CardHeader
                eyebrow="Delivery shape"
                title="Where the work sits"
                description="Task distribution across the workflow for every project in this workspace."
                action={
                  activeProject ? (
                    <Link
                      to={`/w/${workspace.slug}/projects/${activeProject.id}/analytics`}
                      className="text-link"
                    >
                      Project analytics <ArrowRight size={13} />
                    </Link>
                  ) : null
                }
              />
              {data.totalTasks === 0 ? (
                <EmptyState
                  icon={<ListTodo size={20} />}
                  title="No tasks yet"
                  description="Create a project and add work to see the delivery picture."
                  action={
                    <Link to={`/w/${workspace.slug}/projects`} className="btn btn--secondary btn--sm">
                      Go to projects
                    </Link>
                  }
                />
              ) : (
                <div className="delivery-overview">
                  <DonutChart
                    data={TASK_STATUS_ORDER.map((status) => ({
                      label: statusLabel(status),
                      value:
                        data.statusDistribution.find((entry) => entry.status === status)?.count ?? 0,
                      tone: TASK_STATUS_META[status].tone,
                    }))}
                    centerLabel="tasks"
                  />
                  <div className="delivery-overview__aside">
                    <CompletionRing value={completion} sublabel="completed" />
                    <dl className="mini-facts">
                      <div>
                        <dt>In progress</dt>
                        <dd>
                          {data.statusDistribution.find((entry) => entry.status === "IN_PROGRESS")?.count ?? 0}
                        </dd>
                      </div>
                      <div>
                        <dt>In review</dt>
                        <dd>
                          {data.statusDistribution.find((entry) => entry.status === "IN_REVIEW")?.count ?? 0}
                        </dd>
                      </div>
                      <div>
                        <dt>Backlog</dt>
                        <dd>
                          {data.statusDistribution.find((entry) => entry.status === "BACKLOG")?.count ?? 0}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader
                eyebrow="Running now"
                title="Active sprints"
                action={<Badge tone="neutral">{data.activeSprints.length}</Badge>}
              />
              {data.activeSprints.length === 0 ? (
                <EmptyState
                  icon={<Timer size={18} />}
                  title="No active sprint"
                  description="Start a sprint to give the team a short, explicit horizon."
                  compact
                />
              ) : (
                <ul className="sprint-mini-list">
                  {data.activeSprints.map((sprint) => {
                    const project = projects.find((candidate) => candidate.id === sprint.projectId);
                    return (
                      <li key={sprint.id}>
                        <Link
                          to={`/w/${workspace.slug}/projects/${sprint.projectId}/sprints`}
                          className="sprint-mini"
                        >
                          <div className="sprint-mini__head">
                            <span>
                              {project ? <KeyChip>{project.key}</KeyChip> : null}
                              <strong>{sprint.name}</strong>
                            </span>
                            <span className="mono sprint-mini__pct">{sprint.progress}%</span>
                          </div>
                          <ProgressBar value={sprint.progress} size="sm" label={`${sprint.name} progress`} />
                          <div className="sprint-mini__meta">
                            <span>
                              {sprint.doneTasks}/{sprint.totalTasks} done
                            </span>
                            <span>
                              <CalendarClock size={12} /> {formatShortDate(sprint.endDate)}
                            </span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <div className="split split--sidebar">
            <Card>
              <CardHeader
                eyebrow="Assigned to you"
                title="My work"
                description="Open tasks where you are the assignee."
                action={
                  data.myTasks.length > 0 && activeProject ? (
                    <Link
                      to={`/w/${workspace.slug}/projects/${activeProject.id}/board`}
                      className="text-link"
                    >
                      Board <ArrowRight size={13} />
                    </Link>
                  ) : null
                }
              />
              {data.myTasks.length === 0 ? (
                <EmptyState
                  icon={<ListTodo size={18} />}
                  title="Nothing assigned to you"
                  description="Pick up work from a project board, or assign a task to yourself."
                  compact
                  action={
                    activeProject ? (
                      <Link
                        to={`/w/${workspace.slug}/projects/${activeProject.id}/board`}
                        className="btn btn--secondary btn--sm"
                      >
                        Open the board
                      </Link>
                    ) : null
                  }
                />
              ) : (
                <ul className="my-tasks">
                  {data.myTasks.map((task) => (
                    <li key={task.id}>
                      <Link
                        to={`/w/${workspace.slug}/projects/${task.projectId}/tasks/${task.id}`}
                        className="my-task"
                      >
                        <span className="my-task__key mono">{task.key}</span>
                        <span className="my-task__title">{task.title}</span>
                        <StatusBadge status={task.status} />
                        <span className="my-task__due">
                          {task.dueDate ? dueLabel(task.dueDate, task.status) : "No due date"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                eyebrow="Capacity"
                title="Workload"
                description="Open tasks by assignee across the workspace."
              />
              <BarList
                items={data.workload.map((entry) => ({
                  label: entry.displayName,
                  value: entry.openTasks,
                  tone: "accent",
                }))}
                emptyLabel="No open work assigned yet."
              />
              {data.workload.length > 0 ? (
                <p className="panel-footnote">
                  <Users size={13} /> Counts include blocked and in-review work.
                </p>
              ) : null}
            </Card>
          </div>

          <div className="split">
            <Card>
              <CardHeader
                eyebrow="Audit trail"
                title="Recent activity"
                description="Every status change, comment and connection is recorded."
              />
              <ActivityList
                items={data.recentActivity}
                workspaceSlug={workspace.slug}
                showProject
              />
            </Card>

            <Card>
              <CardHeader
                eyebrow="GitHub"
                title="Recent pull requests"
                action={
                  <Link to={`/w/${workspace.slug}/github`} className="text-link">
                    GitHub settings <ArrowRight size={13} />
                  </Link>
                }
              />
              {data.recentPullRequests.length === 0 ? (
                <EmptyState
                  icon={<GitPullRequest size={18} />}
                  title="No pull requests"
                  description="Connect a repository to bring review activity into DevFlow."
                  compact
                />
              ) : (
                <ul className="pr-mini-list">
                  {data.recentPullRequests.map((pullRequest) => (
                    <li key={pullRequest.id} className="pr-mini">
                      <span className={`pr-state pr-state--${pullRequest.state.toLowerCase()}`}>
                        <GitPullRequest size={13} />
                      </span>
                      <div className="pr-mini__body">
                        <span className="pr-mini__title">
                          #{pullRequest.number} {pullRequest.title}
                        </span>
                        <span className="pr-mini__meta">
                          {pullRequest.repositoryFullName}
                          {pullRequest.taskKey ? ` · ${pullRequest.taskKey}` : ""} ·{" "}
                          {relativeTime(pullRequest.updatedAt)}
                        </span>
                      </div>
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
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {projects.length === 0 && !projectsLoading ? (
            <Card>
              <EmptyState
                icon={<FolderKanban size={20} />}
                title="This workspace has no projects"
                description="Create a project to unlock the board, sprints and analytics."
                action={
                  <Link to={`/w/${workspace.slug}/projects?create=1`} className="btn btn--primary">
                    <Plus size={15} />
                    Create a project
                  </Link>
                }
              />
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
