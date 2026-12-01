import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { StatusBadge } from "../components/ui/Badge";
import { TaskForm } from "../components/TaskForm";
import { ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { sprintApi, taskApi, type TaskWriteInput } from "../lib/api";
import { invalidateProjectWork } from "../lib/invalidation";
import { toDateInput } from "../lib/format";

export function TaskEditPage() {
  const { projectId, taskId } = useParams();
  const id = Number(projectId);
  const taskIdNumber = Number(taskId);
  const { workspace, members } = useWorkspace();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const projectQuery = useProject(workspace.id, id);
  const taskQuery = useQuery({
    queryKey: ["task", workspace.id, id, taskIdNumber],
    queryFn: () => taskApi.get(workspace.id, id, taskIdNumber),
    enabled: Boolean(id && taskIdNumber),
  });
  const sprintsQuery = useQuery({
    queryKey: ["sprints", workspace.id, id],
    queryFn: () => sprintApi.list(workspace.id, id),
    enabled: Boolean(id),
  });

  const project = projectQuery.data?.project;
  const task = taskQuery.data?.task;
  useDocumentTitle(task ? `Edit ${task.key}` : "Edit task");

  const update = useMutation({
    mutationFn: (input: TaskWriteInput) => {
      if (!task) throw new Error("Task is not loaded.");
      return taskApi.update(workspace.id, id, task.id, {
        ...input,
        version: task.version,
      });
    },
    onSuccess: (updated) => {
      invalidateProjectWork(queryClient, workspace.id, id, updated.id);
      toast.success(`${updated.key} updated`);
      navigate(`/w/${workspace.slug}/projects/${id}/tasks/${updated.id}`);
    },
  });

  if (projectQuery.isPending || taskQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={0} panels={1} />
      </div>
    );
  }

  if (projectQuery.isError || !project || taskQuery.isError || !task || !taskQuery.data) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Task not found"
          error={
            taskQuery.error ??
            projectQuery.error ??
            new Error("This task does not exist in the project.")
          }
          onRetry={() => {
            void taskQuery.refetch();
            void projectQuery.refetch();
          }}
        />
        <Link
          to={`/w/${workspace.slug}/projects/${project?.id ?? id}/board`}
          className="text-link"
        >
          Back to the board
        </Link>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{task.key}</KeyChip>
            <StatusBadge status={task.status} />
            <span className="mono">Version {task.version}</span>
          </>
        }
        title={`Edit ${task.key}`}
        description="Changes are checked against the version you loaded. A stale save is rejected rather than overwriting newer work."
        actions={
          <Link
            to={`/w/${workspace.slug}/projects/${project.id}/tasks/${task.id}`}
            className="btn btn--secondary"
          >
            <ArrowLeft size={15} />
            <span>Back to task</span>
          </Link>
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      {task.archived ? (
        <div className="card">
          <ErrorState
            title="This task is archived"
            error={new Error("Restore the task from its detail page before editing it.")}
          />
          <Link
            to={`/w/${workspace.slug}/projects/${project.id}/tasks/${task.id}`}
            className="text-link"
          >
            Open the task detail
          </Link>
        </div>
      ) : (
        <TaskForm
          initial={{
            title: task.title,
            description: task.description,
            priority: task.priority,
            assigneeId: task.assignee?.id ?? null,
            sprintId: task.sprint?.id ?? null,
            dueDate: toDateInput(task.dueDate),
            labelIds: task.labels.map((label) => label.id),
          }}
          members={members}
          labels={projectQuery.data?.labels ?? []}
          sprints={sprintsQuery.data ?? []}
          submitLabel="Save changes"
          loading={update.isPending}
          error={update.error}
          onSubmit={(input) => update.mutate(input)}
          onCancel={() =>
            navigate(`/w/${workspace.slug}/projects/${project.id}/tasks/${task.id}`)
          }
        />
      )}
    </div>
  );
}
