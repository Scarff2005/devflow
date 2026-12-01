import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { FilterX, ListTodo, Plus, Search, Timer } from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { ProjectStatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Select } from "../components/ui/Form";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { KanbanBoard } from "../components/KanbanBoard";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { sprintApi, taskApi } from "../lib/api";
import { ApiRequestError } from "../lib/api";
import type { TaskPriority, TaskStatus, TaskSummary } from "../types/api";
import { TASK_PRIORITY_META, TASK_PRIORITY_ORDER } from "../lib/constants";
import { classNames, statusLabel } from "../lib/format";

export function BoardPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { workspace, members } = useWorkspace();
  const toast = useToast();
  const queryClient = useQueryClient();
  const projectQuery = useProject(workspace.id, id);
  const boardQuery = useQuery({
    queryKey: ["board", workspace.id, id],
    queryFn: () => taskApi.board(workspace.id, id),
    enabled: Boolean(id),
  });
  const sprintsQuery = useQuery({
    queryKey: ["sprints", workspace.id, id],
    queryFn: () => sprintApi.list(workspace.id, id),
    enabled: Boolean(id),
  });

  const [query, setQuery] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [sprintId, setSprintId] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const project = projectQuery.data?.project;
  useDocumentTitle(project ? `${project.name} board` : "Board");

  const boardKey = ["board", workspace.id, id];

  const move = useMutation({
    mutationFn: ({ task, status }: { task: TaskSummary; status: TaskStatus }) =>
      taskApi.changeStatus(workspace.id, id, task.id, status, task.version),
    onMutate: async ({ task, status }) => {
      await queryClient.cancelQueries({ queryKey: boardKey });
      const previous = queryClient.getQueryData<TaskSummary[]>(boardKey);
      queryClient.setQueryData<TaskSummary[]>(boardKey, (current) =>
        current?.map((candidate) =>
          candidate.id === task.id ? { ...candidate, status } : candidate,
        ),
      );
      return { previous };
    },
    onError: (error, variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(boardKey, context.previous);
      }
      const stale = error instanceof ApiRequestError && error.code === "STALE_WRITE";
      toast.error(
        stale ? "The task changed while you were moving it" : "Could not move the task",
        stale
          ? "The board has been refreshed with the latest version. Try the move again."
          : error instanceof Error
            ? error.message
            : "The server rejected the change.",
      );
      if (variables) {
        void queryClient.invalidateQueries({ queryKey: boardKey });
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<TaskSummary[]>(boardKey, (current) =>
        current?.map((candidate) =>
          candidate.id === updated.id
            ? {
                ...candidate,
                status: updated.status,
                version: updated.version,
                updatedAt: updated.updatedAt,
              }
            : candidate,
        ),
      );
      toast.success(`${updated.key} moved to ${statusLabel(updated.status)}`);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: boardKey });
      void queryClient.invalidateQueries({ queryKey: ["dashboard", workspace.id] });
      void queryClient.invalidateQueries({ queryKey: ["project", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["project-analytics", workspace.id, id] });
    },
  });

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (boardQuery.data ?? []).filter((task) => {
      if (needle && !`${task.key} ${task.title}`.toLowerCase().includes(needle)) return false;
      if (assigneeId && String(task.assignee?.id ?? "") !== assigneeId) return false;
      if (priority && task.priority !== priority) return false;
      if (sprintId && String(task.sprint?.id ?? "") !== sprintId) return false;
      return true;
    });
  }, [boardQuery.data, query, assigneeId, priority, sprintId]);

  const filtersActive = Boolean(query || assigneeId || priority || sprintId);
  const clearFilters = () => {
    setQuery("");
    setAssigneeId("");
    setPriority("");
    setSprintId("");
  };

  if (projectQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={0} panels={1} />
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

  const readOnly = project.status === "ARCHIVED";
  const closed = project.status === "ARCHIVED" || project.status === "COMPLETED";

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{project.key}</KeyChip>
            <ProjectStatusBadge status={project.status} />
            <span className="mono">
              {boardQuery.data?.length ?? 0} {(boardQuery.data?.length ?? 0) === 1 ? "task" : "tasks"}
            </span>
          </>
        }
        title={`${project.name} board`}
        description="Drag cards between columns to move work forward. The server validates every transition, so skipped stages are rejected."
        actions={
          <>
            <Link
              to={`/w/${workspace.slug}/projects/${project.id}/sprints`}
              className="btn btn--secondary"
            >
              <Timer size={15} />
              <span>Sprints</span>
            </Link>
            {!closed ? (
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

      {readOnly ? (
        <div className="inline-message inline-message--warning">
          This project is archived. The board is read-only until it is restored.
        </div>
      ) : null}

      <div className="board-toolbar">
        <div className="toolbar__search">
          <Search size={15} className="toolbar__search-icon" aria-hidden="true" />
          <input
            className="input"
            placeholder="Search this board"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search tasks on this board"
          />
        </div>
        <button
          type="button"
          className={classNames("filter-toggle", filtersActive && "is-active")}
          onClick={() => setFiltersOpen((current) => !current)}
        >
          Filters
          {filtersActive ? <span className="filter-toggle__count">on</span> : null}
        </button>
        {filtersOpen ? (
          <div className="board-filters">
            <Select
              aria-label="Filter by assignee"
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
            >
              <option value="">Anyone</option>
              {members.map((member) => (
                <option key={member.user.id} value={member.user.id}>
                  {member.user.displayName}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as TaskPriority | "")}
            >
              <option value="">Any priority</option>
              {TASK_PRIORITY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {TASK_PRIORITY_META[value].label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by sprint"
              value={sprintId}
              onChange={(event) => setSprintId(event.target.value)}
            >
              <option value="">Any sprint</option>
              {(sprintsQuery.data ?? []).map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                  {sprint.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <span className="toolbar__spacer" />
        {filtersActive ? (
          <Button variant="ghost" size="sm" icon={<FilterX size={14} />} onClick={clearFilters}>
            Clear
          </Button>
        ) : null}
        <span className="toolbar__count">
          {filtered.length === (boardQuery.data?.length ?? 0)
            ? `${filtered.length} visible`
            : `${filtered.length} of ${boardQuery.data?.length ?? 0}`}
        </span>
      </div>

      {boardQuery.isPending ? (
        <div className="kanban">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="kanban__column" key={index}>
              <div className="kanban__column-head">
                <span className="skeleton" style={{ width: 70, height: 10 }} />
              </div>
              <div className="kanban__cards">
                <span className="skeleton" style={{ width: "100%", height: 96 }} />
                <span className="skeleton" style={{ width: "100%", height: 76 }} />
              </div>
            </div>
          ))}
        </div>
      ) : boardQuery.isError ? (
        <ErrorState
          title="Could not load the board"
          error={boardQuery.error}
          onRetry={() => void boardQuery.refetch()}
        />
      ) : (boardQuery.data ?? []).length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ListTodo size={20} />}
            title="No tasks on the board"
            description="Create a task and it will appear in the backlog. Move it through the workflow as work progresses."
            action={
              closed ? null : (
                <Link
                  to={`/w/${workspace.slug}/projects/${project.id}/tasks/new`}
                  className="btn btn--primary"
                >
                  <Plus size={15} />
                  Create the first task
                </Link>
              )
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Search size={20} />}
            title="No tasks match those filters"
            description="Try a different search term or clear the active filters."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        </div>
      ) : (
        <KanbanBoard
          tasks={filtered}
          workspaceSlug={workspace.slug}
          canEdit={!readOnly}
          onMove={(task, status) => move.mutate({ task, status })}
        />
      )}

      <p className="board-footnote">
        <span className="mono">WORKFLOW</span>
        Backlog → To do → In progress → In review → Done. Blocked is available from every
        active stage. Done can return to In progress.
      </p>
    </div>
  );
}
