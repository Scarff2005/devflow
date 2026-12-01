import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock3,
  ListTodo,
  Timer,
  TriangleAlert,
} from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { Card, CardHeader, MetricCard } from "../components/ui/Card";
import { BarList, CompletionRing, DonutChart, ProgressBar } from "../components/ui/Charts";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { ActivityList } from "../components/ActivityList";
import { Badge, SprintStatusBadge } from "../components/ui/Badge";
import { useWorkspace } from "../context/WorkspaceContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { analyticsApi } from "../lib/api";
import {
  TASK_PRIORITY_META,
  TASK_PRIORITY_ORDER,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
} from "../lib/constants";
import {
  formatHours,
  formatShortDate,
  statusLabel,
} from "../lib/format";

export function AnalyticsPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { workspace } = useWorkspace();
  const projectQuery = useProject(workspace.id, id);
  const analyticsQuery = useQuery({
    queryKey: ["project-analytics", workspace.id, id],
    queryFn: () => analyticsApi.project(workspace.id, id),
    enabled: Boolean(id),
  });

  const project = projectQuery.data?.project;
  const analytics = analyticsQuery.data;
  useDocumentTitle(project ? `${project.name} analytics` : "Analytics");

  if (projectQuery.isPending || analyticsQuery.isPending) {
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
          error={projectQuery.error ?? new Error("This project is not available.")}
          onRetry={() => void projectQuery.refetch()}
        />
        <Link to={`/w/${workspace.slug}/projects`} className="text-link">
          Back to projects
        </Link>
      </div>
    );
  }

  if (analyticsQuery.isError || !analytics) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Could not load analytics"
          error={analyticsQuery.error}
          onRetry={() => void analyticsQuery.refetch()}
        />
      </div>
    );
  }

  const statusData = TASK_STATUS_ORDER.map((status) => ({
    label: statusLabel(status),
    value: analytics.statusDistribution.find((entry) => entry.status === status)?.count ?? 0,
    tone: TASK_STATUS_META[status].tone,
  }));
  const priorityData = TASK_PRIORITY_ORDER.map((priority) => ({
    label: TASK_PRIORITY_META[priority].label,
    value: analytics.priorityDistribution.find((entry) => entry.priority === priority)?.count ?? 0,
    tone: TASK_PRIORITY_META[priority].tone,
  }));

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{project.key}</KeyChip>
            <span className="mono">Analytics</span>
          </>
        }
        title="Delivery analytics"
        description={`Measured from the tasks, sprints and history in ${project.name}. No estimates or synthetic data.`}
        actions={
          <>
            <Link
              to={`/w/${workspace.slug}/projects/${project.id}`}
              className="btn btn--secondary"
            >
              <ArrowLeft size={15} />
              <span>Project overview</span>
            </Link>
            <Link
              to={`/w/${workspace.slug}/projects/${project.id}/board`}
              className="btn btn--primary"
            >
              <ListTodo size={15} />
              <span>Open board</span>
            </Link>
          </>
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      {analytics.totalTasks === 0 ? (
        <Card>
          <EmptyState
            icon={<BarChart3 size={20} />}
            title="Nothing to measure yet"
            description="Analytics appear once this project has tasks. Create a task or import work onto the board."
            action={
              <Link
                to={`/w/${workspace.slug}/projects/${project.id}/tasks/new`}
                className="btn btn--primary"
              >
                Create a task
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="metric-grid">
            <MetricCard
              label="Completion rate"
              value={`${analytics.completionRate}%`}
              hint={`${analytics.completedTasks} of ${analytics.totalTasks} tasks done`}
              icon={<CheckCircle2 size={16} />}
              tone="success"
            />
            <MetricCard
              label="Average completion"
              value={
                analytics.averageCompletionHours !== null &&
                analytics.averageCompletionHours !== undefined
                  ? formatHours(analytics.averageCompletionHours)
                  : "—"
              }
              hint="From task creation to Done"
              icon={<Clock3 size={16} />}
              tone="info"
            />
            <MetricCard
              label="Open tasks"
              value={analytics.openTasks}
              hint={`${analytics.blockedTasks} blocked · ${analytics.overdueTasks} overdue`}
              icon={<ListTodo size={16} />}
              tone="accent"
            />
            <MetricCard
              label="Sprints"
              value={analytics.sprints.length}
              hint={`${analytics.sprints.filter((sprint) => sprint.status === "ACTIVE").length} active`}
              icon={<Timer size={16} />}
              tone="neutral"
            />
          </div>

          <div className="analytics-grid">
            <Card>
              <CardHeader
                eyebrow="Distribution"
                title="Status mix"
                description="Where every task in the project currently sits."
              />
              <DonutChart data={statusData} centerLabel="tasks" />
            </Card>

            <Card>
              <CardHeader
                eyebrow="Commitment"
                title="Completion"
                description="Completed work against the full backlog."
              />
              <div className="completion-panel">
                <CompletionRing value={analytics.completionRate} sublabel="of all tasks" />
                <div className="completion-panel__facts">
                  <div>
                    <span className="mono">{analytics.completedTasks}</span>
                    <small>Done</small>
                  </div>
                  <div>
                    <span className="mono">{analytics.openTasks}</span>
                    <small>Open</small>
                  </div>
                  <div>
                    <span className="mono">{analytics.overdueTasks}</span>
                    <small>Overdue</small>
                  </div>
                </div>
              </div>
              {analytics.blockedTasks > 0 ? (
                <div className="inline-message inline-message--danger">
                  <TriangleAlert size={14} /> {analytics.blockedTasks} blocked{" "}
                  {analytics.blockedTasks === 1 ? "task needs" : "tasks need"} a decision.
                </div>
              ) : null}
            </Card>

            <Card>
              <CardHeader
                eyebrow="Priority"
                title="What matters most"
                description="The priority mix of all tasks in the project."
              />
              <BarList items={priorityData} />
            </Card>

            <Card>
              <CardHeader
                eyebrow="Capacity"
                title="Workload"
                description="Open tasks by assignee, including blocked and review work."
              />
              <BarList
                items={analytics.workload.map((entry) => ({
                  label: entry.displayName,
                  value: entry.openTasks,
                  tone: "accent",
                }))}
                emptyLabel="No open work is assigned."
              />
            </Card>
          </div>

          <div className="split">
            <Card>
              <CardHeader
                eyebrow="Cadence"
                title="Sprint performance"
                description="Progress is measured from the tasks attached to each sprint."
              />
              {analytics.sprints.length === 0 ? (
                <EmptyState
                  icon={<Timer size={18} />}
                  title="No sprints yet"
                  description="Sprint statistics appear once the team plans a sprint."
                  compact
                />
              ) : (
                <ul className="sprint-table">
                  {analytics.sprints.map((sprint) => (
                    <li key={sprint.id}>
                      <div className="sprint-table__head">
                        <span className="sprint-table__name">{sprint.name}</span>
                        <SprintStatusBadge status={sprint.status} />
                        <Badge tone="neutral">{sprint.progress}%</Badge>
                      </div>
                      <ProgressBar
                        value={sprint.progress}
                        size="sm"
                        tone={sprint.status === "COMPLETED" ? "success" : "accent"}
                      />
                      <div className="sprint-table__meta">
                        <span>
                          {sprint.doneTasks}/{sprint.totalTasks} done · {sprint.blockedTasks} blocked
                        </span>
                        <span>
                          {formatShortDate(sprint.startDate)} → {formatShortDate(sprint.endDate)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader eyebrow="Audit trail" title="Recent activity" />
              <ActivityList
                items={analytics.recentActivity}
                workspaceSlug={workspace.slug}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
