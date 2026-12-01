import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  CalendarRange,
  CheckCircle2,
  ListTodo,
  Plus,
  Target,
  Timer,
  TriangleAlert,
  X,
} from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { Card, CardHeader, MetricCard } from "../components/ui/Card";
import { Badge, SprintStatusBadge, StatusBadge } from "../components/ui/Badge";
import { Button, IconButton } from "../components/ui/Button";
import { Field, FormAlert, Input, Select, Textarea } from "../components/ui/Form";
import { Modal } from "../components/ui/Modal";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { ProgressBar } from "../components/ui/Charts";
import { Avatar } from "../components/ui/Avatar";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { sprintApi, taskApi, type SprintInput } from "../lib/api";
import type { Sprint } from "../types/api";
import {
  classNames,
  formatDate,
  formatShortDate,
  relativeTime,
} from "../lib/format";

function defaultDates() {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 14);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function SprintDialog({
  open,
  onClose,
  sprint,
  suggestedName,
}: {
  open: boolean;
  onClose: () => void;
  sprint?: Sprint | null;
  suggestedName: string;
}) {
  const { workspace } = useWorkspace();
  const { projectId } = useParams();
  const id = Number(projectId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const defaults = defaultDates();

  useEffect(() => {
    if (!open) return;
    setName(sprint?.name ?? suggestedName);
    setGoal(sprint?.goal ?? "");
    setStartDate(sprint?.startDate ?? defaults.start);
    setEndDate(sprint?.endDate ?? defaults.end);
    // The defaults intentionally reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sprint]);

  const mutation = useMutation({
    mutationFn: (input: SprintInput) =>
      sprint
        ? sprintApi.update(workspace.id, id, sprint.id, input)
        : sprintApi.create(workspace.id, id, input),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["sprints", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["sprint", workspace.id, id, result.id] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard", workspace.id] });
      toast.success(sprint ? "Sprint updated" : "Sprint created", result.name);
      onClose();
    },
  });

  const submit = () => {
    if (!name.trim() || !startDate || !endDate) return;
    mutation.mutate({
      name: name.trim(),
      goal: goal.trim() || undefined,
      startDate,
      endDate,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title={sprint ? "Edit sprint" : "Plan a sprint"}
      description="A sprint gives the team a short horizon and a measurable goal."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={submit}
            loading={mutation.isPending}
            disabled={!name.trim() || !startDate || !endDate}
          >
            {sprint ? "Save sprint" : "Create sprint"}
          </Button>
        </>
      }
    >
      <FormAlert error={mutation.error} title="Could not save the sprint" />
      <div className="form">
        <Field label="Sprint name" htmlFor="sprint-name" required>
          <Input
            id="sprint-name"
            placeholder={suggestedName}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Sprint goal" htmlFor="sprint-goal" hint="Optional, but useful: one sentence of intent.">
          <Textarea
            id="sprint-goal"
            rows={2}
            placeholder="Close the checkout reliability gaps before the partner demo."
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
          />
        </Field>
        <div className="form-row">
          <Field label="Start date" htmlFor="sprint-start" required>
            <Input
              id="sprint-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </Field>
          <Field label="End date" htmlFor="sprint-end" required>
            <Input
              id="sprint-end"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export function SprintsPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { workspace, canManage } = useWorkspace();
  const toast = useToast();
  const queryClient = useQueryClient();
  const projectQuery = useProject(workspace.id, id);
  const sprintsQuery = useQuery({
    queryKey: ["sprints", workspace.id, id],
    queryFn: () => sprintApi.list(workspace.id, id),
    enabled: Boolean(id),
  });
  const boardQuery = useQuery({
    queryKey: ["board", workspace.id, id],
    queryFn: () => taskApi.board(workspace.id, id),
    enabled: Boolean(id),
  });

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Sprint | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState("");
  const [addTaskId, setAddTaskId] = useState("");

  const project = projectQuery.data?.project;
  const sprints = sprintsQuery.data ?? [];
  const activeSprint = sprints.find((sprint) => sprint.status === "ACTIVE");
  const effectiveId = selectedId ?? activeSprint?.id ?? sprints[0]?.id ?? null;
  const selected = sprints.find((sprint) => sprint.id === effectiveId) ?? null;

  const detailQuery = useQuery({
    queryKey: ["sprint", workspace.id, id, effectiveId],
    queryFn: () => sprintApi.get(workspace.id, id, effectiveId as number),
    enabled: Boolean(effectiveId),
  });

  useDocumentTitle(project ? `${project.name} sprints` : "Sprints");

  useEffect(() => {
    setAddTaskId("");
  }, [effectiveId]);

  const startMutation = useMutation({
    mutationFn: () => sprintApi.start(workspace.id, id, effectiveId as number),
    onSuccess: () => {
      setStartOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["sprints", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["sprint", workspace.id, id, effectiveId] });
      void queryClient.invalidateQueries({ queryKey: ["board", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard", workspace.id] });
      toast.success("Sprint started", "Backlog tasks in the sprint moved to To do.");
    },
    onError: (error) => {
      toast.error(
        "Could not start the sprint",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const completeMutation = useMutation({
    mutationFn: () =>
      sprintApi.complete(
        workspace.id,
        id,
        effectiveId as number,
        moveTarget ? Number(moveTarget) : null,
      ),
    onSuccess: () => {
      setCompleteOpen(false);
      setMoveTarget("");
      void queryClient.invalidateQueries({ queryKey: ["sprints", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["sprint", workspace.id, id, effectiveId] });
      void queryClient.invalidateQueries({ queryKey: ["board", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard", workspace.id] });
      toast.success("Sprint completed", moveTarget ? "Incomplete tasks moved to the selected sprint." : "Incomplete tasks returned to the backlog.");
    },
    onError: (error) => {
      toast.error(
        "Could not complete the sprint",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const addTaskMutation = useMutation({
    mutationFn: () =>
      sprintApi.addTask(workspace.id, id, effectiveId as number, Number(addTaskId)),
    onSuccess: () => {
      setAddTaskId("");
      void queryClient.invalidateQueries({ queryKey: ["sprint", workspace.id, id, effectiveId] });
      void queryClient.invalidateQueries({ queryKey: ["sprints", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["board", workspace.id, id] });
      toast.success("Task added to sprint");
    },
    onError: (error) => {
      toast.error(
        "Could not add the task",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const removeTaskMutation = useMutation({
    mutationFn: (taskId: number) =>
      sprintApi.removeTask(workspace.id, id, effectiveId as number, taskId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sprint", workspace.id, id, effectiveId] });
      void queryClient.invalidateQueries({ queryKey: ["sprints", workspace.id, id] });
      void queryClient.invalidateQueries({ queryKey: ["board", workspace.id, id] });
      toast.success("Task removed from sprint");
    },
    onError: (error) => {
      toast.error(
        "Could not remove the task",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  if (projectQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={3} panels={2} />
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

  const plannedSprints = sprints.filter((sprint) => sprint.status !== "COMPLETED");
  const sprintTasks = detailQuery.data?.tasks ?? [];
  const taskIdsInSprint = new Set(sprintTasks.map((task) => task.id));
  const addableTasks = (boardQuery.data ?? []).filter(
    (task) => !taskIdsInSprint.has(task.id) && task.status !== "DONE",
  );
  const nextSprintNumber = String(sprints.length + 1).padStart(2, "0");
  const suggestedName = `Sprint ${nextSprintNumber}`;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{project.key}</KeyChip>
            <span className="mono">
              {sprints.length} {sprints.length === 1 ? "sprint" : "sprints"}
            </span>
          </>
        }
        title="Sprints"
        description="Plan a horizon, commit to a set of tasks, and close it deliberately. Completed sprints stay visible as history."
        actions={
          canManage ? (
            <Button
              variant="primary"
              icon={<Plus size={15} />}
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              New sprint
            </Button>
          ) : (
            <Badge tone="neutral">Managers plan sprints</Badge>
          )
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      {sprints.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Timer size={20} />}
            title="No sprints yet"
            description="A sprint turns a list of tasks into a committed, time-boxed goal."
            action={
              canManage ? (
                <Button
                  variant="primary"
                  icon={<Plus size={15} />}
                  onClick={() => {
                    setEditing(null);
                    setDialogOpen(true);
                  }}
                >
                  Plan the first sprint
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <>
          {activeSprint ? (
            <Card className="active-sprint-banner">
              <div className="active-sprint-banner__main">
                <span className="eyebrow">
                  <Target size={12} /> Active sprint
                </span>
                <h2>{activeSprint.name}</h2>
                <p>{activeSprint.goal || "No sprint goal was recorded."}</p>
              </div>
              <div className="active-sprint-banner__metrics">
                <div>
                  <span className="mono">{activeSprint.progress}%</span>
                  <small>complete</small>
                </div>
                <div>
                  <span className="mono">{activeSprint.doneTasks}/{activeSprint.totalTasks}</span>
                  <small>tasks done</small>
                </div>
                <div>
                  <span className="mono">{formatShortDate(activeSprint.endDate)}</span>
                  <small>sprint ends</small>
                </div>
              </div>
              <ProgressBar value={activeSprint.progress} />
            </Card>
          ) : (
            <div className="inline-message inline-message--info">
              <CalendarRange size={14} /> No sprint is active. Start a planned sprint when the
              team is ready to commit.
            </div>
          )}

          <div className="split split--sprints">
            <div className="sprint-list">
              {sprints.map((sprint) => (
                <button
                  key={sprint.id}
                  type="button"
                  className={classNames("sprint-list__item", sprint.id === effectiveId && "is-active")}
                  onClick={() => setSelectedId(sprint.id)}
                >
                  <div className="sprint-list__top">
                    <span className="sprint-list__name">{sprint.name}</span>
                    <SprintStatusBadge status={sprint.status} />
                  </div>
                  <div className="sprint-list__dates">
                    <CalendarRange size={12} />
                    {formatShortDate(sprint.startDate)} → {formatShortDate(sprint.endDate)}
                  </div>
                  <ProgressBar value={sprint.progress} size="sm" tone={sprint.status === "COMPLETED" ? "success" : "accent"} />
                  <div className="sprint-list__meta">
                    <span>
                      {sprint.doneTasks}/{sprint.totalTasks} done
                    </span>
                    {sprint.blockedTasks > 0 ? (
                      <span className="text-danger">
                        <TriangleAlert size={11} /> {sprint.blockedTasks} blocked
                      </span>
                    ) : null}
                    <span>{sprint.progress}%</span>
                  </div>
                </button>
              ))}
            </div>

            <Card className="sprint-detail">
              {selected ? (
                <>
                  <CardHeader
                    eyebrow="Sprint detail"
                    title={
                      <span className="sprint-detail__title">
                        {selected.name}
                        <SprintStatusBadge status={selected.status} />
                      </span>
                    }
                    description={selected.goal || "No goal recorded for this sprint."}
                    action={
                      canManage ? (
                        <div className="button-row">
                          {selected.status !== "COMPLETED" ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setEditing(selected);
                                setDialogOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                          ) : null}
                          {selected.status === "PLANNED" ? (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => setStartOpen(true)}
                              disabled={selected.totalTasks === 0}
                              title={
                                selected.totalTasks === 0
                                  ? "Add at least one task before starting"
                                  : undefined
                              }
                            >
                              Start sprint
                            </Button>
                          ) : null}
                          {selected.status === "ACTIVE" ? (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => setCompleteOpen(true)}
                            >
                              Complete
                            </Button>
                          ) : null}
                        </div>
                      ) : null
                    }
                  />

                  <div className="metric-grid metric-grid--compact">
                    <MetricCard
                      label="Tasks"
                      value={selected.totalTasks}
                      hint={`${formatDate(selected.startDate)} → ${formatDate(selected.endDate)}`}
                      icon={<ListTodo size={15} />}
                    />
                    <MetricCard
                      label="Done"
                      value={selected.doneTasks}
                      hint={`${selected.progress}% complete`}
                      icon={<CheckCircle2 size={15} />}
                      tone="success"
                    />
                    <MetricCard
                      label="Blocked"
                      value={selected.blockedTasks}
                      hint={selected.blockedTasks > 0 ? "Needs a decision" : "Nothing blocked"}
                      icon={<TriangleAlert size={15} />}
                      tone={selected.blockedTasks > 0 ? "danger" : "neutral"}
                    />
                  </div>

                  {detailQuery.isPending ? (
                    <div className="loading-block">Loading sprint tasks…</div>
                  ) : detailQuery.isError ? (
                    <ErrorState
                      title="Could not load sprint tasks"
                      error={detailQuery.error}
                      onRetry={() => void detailQuery.refetch()}
                    />
                  ) : sprintTasks.length === 0 ? (
                    <EmptyState
                      icon={<ListTodo size={18} />}
                      title="No tasks in this sprint"
                      description="Add tasks from the board to shape the sprint."
                      compact
                    />
                  ) : (
                    <ul className="sprint-tasks">
                      {sprintTasks.map((task) => (
                        <li key={task.id}>
                          <Link
                            to={`/w/${workspace.slug}/projects/${project.id}/tasks/${task.id}`}
                            className="sprint-task"
                          >
                            <span className="sprint-task__key mono">{task.key}</span>
                            <span className="sprint-task__title">{task.title}</span>
                            <StatusBadge status={task.status} />
                            <Avatar user={task.assignee} size="xs" />
                            {task.dueDate ? (
                              <span className="sprint-task__due">{formatShortDate(task.dueDate)}</span>
                            ) : null}
                          </Link>
                          {canManage && selected.status !== "COMPLETED" ? (
                            <IconButton
                              label={`Remove ${task.key} from sprint`}
                              size="sm"
                              onClick={() => removeTaskMutation.mutate(task.id)}
                            >
                              <X size={13} />
                            </IconButton>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canManage && selected.status !== "COMPLETED" ? (
                    <div className="sprint-add">
                      <Select
                        aria-label="Task to add to sprint"
                        value={addTaskId}
                        onChange={(event) => setAddTaskId(event.target.value)}
                      >
                        <option value="">Choose a task…</option>
                        {addableTasks.map((task) => (
                          <option key={task.id} value={task.id}>
                            {task.key} · {task.title}
                          </option>
                        ))}
                      </Select>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Plus size={13} />}
                        disabled={!addTaskId}
                        loading={addTaskMutation.isPending}
                        onClick={() => addTaskMutation.mutate()}
                      >
                        Add to sprint
                      </Button>
                    </div>
                  ) : null}

                  <p className="panel-footnote">
                    {selected.status === "COMPLETED"
                      ? `Completed ${selected.completedAt ? relativeTime(selected.completedAt) : "—"}. This sprint is read-only history.`
                      : selected.status === "PLANNED"
                        ? "Starting the sprint moves its backlog tasks to To do and notifies assignees."
                        : "Incomplete tasks return to the backlog when the sprint closes, unless you move them."}
                  </p>
                </>
              ) : (
                <EmptyState title="Select a sprint" description="Choose a sprint from the list to inspect it." compact />
              )}
            </Card>
          </div>
        </>
      )}

      <SprintDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        sprint={editing}
        suggestedName={suggestedName}
      />

      <Modal
        open={startOpen}
        onClose={() => setStartOpen(false)}
        title={`Start ${selected?.name ?? "sprint"}?`}
        description="The sprint becomes active and backlog tasks in it move to To do. Only one sprint can be active per project."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setStartOpen(false)} disabled={startMutation.isPending}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => startMutation.mutate()} loading={startMutation.isPending}>
              Start sprint
            </Button>
          </>
        }
      >
        <p className="confirm-copy">
          The team will be notified. You can still add or remove tasks while the sprint runs.
        </p>
      </Modal>

      <Modal
        open={completeOpen}
        onClose={() => setCompleteOpen(false)}
        title={`Complete ${selected?.name ?? "sprint"}?`}
        description="The sprint becomes read-only history. Incomplete tasks can move to a planned sprint or back to the backlog."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setCompleteOpen(false)}
              disabled={completeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => completeMutation.mutate()}
              loading={completeMutation.isPending}
            >
              Complete sprint
            </Button>
          </>
        }
      >
        <div className="form">
          <Field
            label="Move incomplete tasks to"
            htmlFor="move-target"
            hint="Leave empty to return them to the backlog."
          >
            <Select
              id="move-target"
              value={moveTarget}
              onChange={(event) => setMoveTarget(event.target.value)}
            >
              <option value="">Backlog</option>
              {plannedSprints
                .filter((sprint) => sprint.id !== selected?.id && sprint.status === "PLANNED")
                .map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name} · {sprint.status.toLowerCase()}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
