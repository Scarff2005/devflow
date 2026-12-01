import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { ProjectStatusBadge } from "../components/ui/Badge";
import { TaskForm } from "../components/TaskForm";
import { ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { sprintApi, taskApi, type TaskWriteInput } from "../lib/api";
import { invalidateProjectWork } from "../lib/invalidation";

export function TaskCreatePage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { workspace, members } = useWorkspace();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const projectQuery = useProject(workspace.id, id);
  const sprintsQuery = useQuery({
    queryKey: ["sprints", workspace.id, id],
    queryFn: () => sprintApi.list(workspace.id, id),
    enabled: Boolean(id),
  });

  const project = projectQuery.data?.project;
  useDocumentTitle(project ? `New task · ${project.key}` : "New task");

  const create = useMutation({
    mutationFn: (input: TaskWriteInput) => taskApi.create(workspace.id, id, input),
    onSuccess: (task) => {
      invalidateProjectWork(queryClient, workspace.id, id, task.id);
      toast.success(`${task.key} created`, "The task is now on the project board.");
      navigate(`/w/${workspace.slug}/projects/${id}/tasks/${task.id}`);
    },
  });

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

  const closed = project.status === "ARCHIVED" || project.status === "COMPLETED";

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{project.key}</KeyChip>
            <ProjectStatusBadge status={project.status} />
            <span className="mono">New task</span>
          </>
        }
        title="Create a task"
        description={`Add work to ${project.name}. A task key is allocated when the task is saved.`}
        actions={
          <Link
            to={`/w/${workspace.slug}/projects/${project.id}/board`}
            className="btn btn--secondary"
          >
            <ArrowLeft size={15} />
            <span>Back to board</span>
          </Link>
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      {closed ? (
        <div className="card">
          <ErrorState
            title="This project is closed"
            error={
              new Error(
                "Tasks cannot be created in an archived or completed project. Restore the project in settings first.",
              )
            }
          />
          <Link
            to={`/w/${workspace.slug}/projects/${project.id}/settings`}
            className="text-link"
          >
            Open project settings
          </Link>
        </div>
      ) : (
        <TaskForm
          members={members}
          labels={projectQuery.data.labels}
          sprints={sprintsQuery.data ?? []}
          submitLabel="Create task"
          loading={create.isPending}
          error={create.error}
          createMode
          onSubmit={(input) => create.mutate(input)}
          onCancel={() => navigate(`/w/${workspace.slug}/projects/${project.id}/board`)}
        />
      )}

      {!closed ? (
        <p className="board-footnote">
          <Plus size={13} /> New tasks start in Backlog, or in To do when assigned to an
          active sprint.
        </p>
      ) : null}
    </div>
  );
}
