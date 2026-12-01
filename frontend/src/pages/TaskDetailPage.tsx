import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Link2,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
} from "lucide-react";
import { PageHeader, KeyChip, MetaItem } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge, LabelChip, StatusBadge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { Button, IconButton } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/Modal";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { FormAlert, Input, Select, Textarea } from "../components/ui/Form";
import { ActivityList } from "../components/ActivityList";
import {
  Dropdown,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
} from "../components/ui/Dropdown";
import { useWorkspace } from "../context/WorkspaceContext";
import { useSession } from "../context/SessionContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { githubApi, taskApi } from "../lib/api";
import { invalidateProjectWork } from "../lib/invalidation";
import { TASK_TRANSITIONS } from "../lib/constants";
import {
  classNames,
  dueLabel,
  formatDate,
  formatDateTime,
  isOverdue,
  relativeTime,
  statusLabel,
} from "../lib/format";
import type { Comment, TaskStatus } from "../types/api";

export function TaskDetailPage() {
  const { projectId, taskId } = useParams();
  const id = Number(projectId);
  const taskIdNumber = Number(taskId);
  const { workspace, canManage } = useWorkspace();
  const { user } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const projectQuery = useProject(workspace.id, id);
  const taskQuery = useQuery({
    queryKey: ["task", workspace.id, id, taskIdNumber],
    queryFn: () => taskApi.get(workspace.id, id, taskIdNumber),
    enabled: Boolean(id && taskIdNumber),
  });
  const repositoriesQuery = useQuery({
    queryKey: ["repositories", workspace.id],
    queryFn: () => githubApi.repositories(workspace.id),
  });

  const [commentBody, setCommentBody] = useState("");
  const [statusError, setStatusError] = useState<unknown>(null);
  const [commentToDelete, setCommentToDelete] = useState<Comment | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [branchRepoId, setBranchRepoId] = useState("");
  const [branchName, setBranchName] = useState("");
  const [prRepoId, setPrRepoId] = useState("");
  const [prNumber, setPrNumber] = useState("");

  const project = projectQuery.data?.project;
  const detail = taskQuery.data;
  const task = detail?.task;
  useDocumentTitle(task ? `${task.key} · ${task.title}` : "Task");

  const taskKeyQuery = ["task", workspace.id, id, taskIdNumber];

  const statusMutation = useMutation({
    mutationFn: (status: TaskStatus) => {
      if (!task) throw new Error("Task is not loaded.");
      return taskApi.changeStatus(workspace.id, id, task.id, status, task.version);
    },
    onSuccess: (updated) => {
      setStatusError(null);
      invalidateProjectWork(queryClient, workspace.id, id, updated.id);
      toast.success(`${updated.key} is now ${statusLabel(updated.status)}`);
    },
    onError: (error) => {
      setStatusError(error);
      toast.error(
        "Could not change the status",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (archived: boolean) => {
      if (!task) throw new Error("Task is not loaded.");
      return taskApi.archive(workspace.id, id, task.id, archived);
    },
    onSuccess: (_data, archived) => {
      invalidateProjectWork(queryClient, workspace.id, id, taskIdNumber);
      setArchiveOpen(false);
      toast.success(archived ? "Task archived" : "Task restored");
      if (archived) {
        navigate(`/w/${workspace.slug}/projects/${id}/board`);
      } else {
        void taskQuery.refetch();
      }
    },
    onError: (error) => {
      toast.error(
        "Could not archive the task",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!task) throw new Error("Task is not loaded.");
      return taskApi.delete(workspace.id, id, task.id);
    },
    onSuccess: () => {
      invalidateProjectWork(queryClient, workspace.id, id);
      toast.success("Task deleted");
      navigate(`/w/${workspace.slug}/projects/${id}/board`);
    },
    onError: (error) => {
      toast.error(
        "Could not delete the task",
        error instanceof Error ? error.message : "The server rejected the deletion.",
      );
    },
  });

  const commentMutation = useMutation({
    mutationFn: (body: string) => {
      if (!task) throw new Error("Task is not loaded.");
      return taskApi.addComment(workspace.id, id, task.id, body);
    },
    onSuccess: () => {
      setCommentBody("");
      void queryClient.invalidateQueries({ queryKey: taskKeyQuery });
      void queryClient.invalidateQueries({ queryKey: ["project-activity", workspace.id, id] });
      toast.success("Comment added");
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: number) => {
      if (!task) throw new Error("Task is not loaded.");
      return taskApi.deleteComment(workspace.id, id, task.id, commentId);
    },
    onSuccess: () => {
      setCommentToDelete(null);
      void queryClient.invalidateQueries({ queryKey: taskKeyQuery });
      toast.success("Comment deleted");
    },
    onError: (error) => {
      toast.error(
        "Could not delete the comment",
        error instanceof Error ? error.message : "The server rejected the deletion.",
      );
    },
  });

  const branchMutation = useMutation({
    mutationFn: () => {
      if (!task) throw new Error("Task is not loaded.");
      return githubApi.linkBranch(
        workspace.id,
        id,
        task.id,
        Number(branchRepoId),
        branchName.trim(),
      );
    },
    onSuccess: () => {
      setBranchName("");
      void queryClient.invalidateQueries({ queryKey: taskKeyQuery });
      toast.success("Branch linked");
    },
    onError: (error) => {
      toast.error(
        "Could not link the branch",
        error instanceof Error ? error.message : "The server rejected the link.",
      );
    },
  });

  const unlinkBranchMutation = useMutation({
    mutationFn: (branchId: number) => {
      if (!task) throw new Error("Task is not loaded.");
      return githubApi.unlinkBranch(workspace.id, id, task.id, branchId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeyQuery });
      toast.success("Branch unlinked");
    },
    onError: (error) => {
      toast.error(
        "Could not unlink the branch",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const pullRequestMutation = useMutation({
    mutationFn: () => {
      if (!task) throw new Error("Task is not loaded.");
      return githubApi.linkPullRequest(
        workspace.id,
        id,
        task.id,
        Number(prRepoId),
        Number(prNumber),
      );
    },
    onSuccess: () => {
      setPrNumber("");
      void queryClient.invalidateQueries({ queryKey: taskKeyQuery });
      toast.success("Pull request linked");
    },
    onError: (error) => {
      toast.error(
        "Could not link the pull request",
        error instanceof Error ? error.message : "The server rejected the link.",
      );
    },
  });

  if (projectQuery.isPending || taskQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={0} panels={2} />
      </div>
    );
  }

  if (projectQuery.isError || taskQuery.isError || !project || !task || !detail) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Task not found"
          error={
            taskQuery.error ??
            projectQuery.error ??
            new Error("This task does not exist in the selected project.")
          }
          onRetry={() => {
            void taskQuery.refetch();
            void projectQuery.refetch();
          }}
        />
        <Link to={`/w/${workspace.slug}/projects/${id}/board`} className="text-link">
          Back to the board
        </Link>
      </div>
    );
  }

  const repositories = (repositoriesQuery.data ?? []).filter(
    (repository) => repository.projectId === project.id,
  );
  const canDelete =
    task.status === "BACKLOG" &&
    detail.branches.length === 0 &&
    detail.pullRequests.length === 0;
  const allowedStatuses = Array.from(new Set<TaskStatus>([task.status, ...TASK_TRANSITIONS[task.status]]));
  const createdBy = task.reporter;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{task.key}</KeyChip>
            <StatusBadge status={task.status} />
            {task.archived ? <Badge tone="neutral">Archived</Badge> : null}
            <span className="mono">
              {project.key} · {project.name}
            </span>
          </>
        }
        title={task.title}
        meta={
          <>
            <MetaItem icon={<UserRound size={13} />} label="Reporter">
              {createdBy ? createdBy.displayName : "System"}
            </MetaItem>
            <MetaItem icon={<CalendarDays size={13} />} label="Created">
              {formatDate(task.createdAt)}
            </MetaItem>
            <MetaItem icon={<CalendarDays size={13} />} label="Updated">
              {relativeTime(task.updatedAt)}
            </MetaItem>
            <MetaItem icon={<MessageSquare size={13} />} label="Comments">
              {detail.comments.length}
            </MetaItem>
          </>
        }
        actions={
          <>
            <Link
              to={`/w/${workspace.slug}/projects/${project.id}/board`}
              className="btn btn--ghost"
            >
              <ArrowLeft size={15} />
              <span>Board</span>
            </Link>
            {!task.archived ? (
              <Link
                to={`/w/${workspace.slug}/projects/${project.id}/tasks/${task.id}/edit`}
                className="btn btn--primary"
              >
                <Pencil size={14} />
                <span>Edit task</span>
              </Link>
            ) : null}
            <Dropdown
              align="end"
              label="Task actions"
              trigger={<MoreHorizontal size={16} />}
              menuClassName="dropdown__menu--actions"
            >
              {(close) => (
                <>
                  {!task.archived ? (
                    <Link
                      to={`/w/${workspace.slug}/projects/${project.id}/tasks/${task.id}/edit`}
                      className="dropdown__item"
                      onClick={close}
                    >
                      <Pencil size={15} />
                      <span>Edit details</span>
                    </Link>
                  ) : null}
                  <DropdownItem
                    icon={task.archived ? <RotateCcw size={15} /> : <Archive size={15} />}
                    onClick={() => {
                      close();
                      setArchiveOpen(true);
                    }}
                  >
                    {task.archived ? "Restore task" : "Archive task"}
                  </DropdownItem>
                  <DropdownSeparator />
                  <DropdownLabel>Delete requires a backlog task with no links.</DropdownLabel>
                  <DropdownItem
                    icon={<Trash2 size={15} />}
                    tone="danger"
                    disabled={!canDelete}
                    onClick={() => {
                      close();
                      setDeleteOpen(true);
                    }}
                  >
                    Delete task
                  </DropdownItem>
                </>
              )}
            </Dropdown>
          </>
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      {task.archived ? (
        <div className="inline-message inline-message--warning">
          This task is archived and read-only. Restore it to edit or move it.
        </div>
      ) : null}

      <div className="task-detail">
        <div className="task-detail__main">
          <Card>
            <CardHeader eyebrow="Brief" title="Description" />
            {task.description ? (
              <div className="prose">{task.description}</div>
            ) : (
              <p className="muted-text">
                No description has been written. Use the edit action to add context and
                acceptance criteria.
              </p>
            )}
            {task.labels.length > 0 ? (
              <div className="chip-row task-detail__labels">
                {task.labels.map((label) => (
                  <LabelChip key={label.id} name={label.name} color={label.color} />
                ))}
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader
              eyebrow="Discussion"
              title={`Comments · ${detail.comments.length}`}
              description="Comments are recorded in the task activity log."
            />
            {detail.comments.length === 0 ? (
              <EmptyState
                icon={<MessageSquare size={18} />}
                title="No comments yet"
                description="Ask a question or leave an update for the team."
                compact
              />
            ) : (
              <ul className="comments">
                {detail.comments.map((comment) => (
                  <li key={comment.id} className="comment">
                    <Avatar user={comment.author} size="sm" />
                    <div className="comment__body">
                      <div className="comment__head">
                        <strong>{comment.author.displayName}</strong>
                        <span>{relativeTime(comment.createdAt)}</span>
                        {comment.edited ? <span className="comment__edited">edited</span> : null}
                        {!task.archived &&
                        (comment.author.id === user?.id || canManage) ? (
                          <IconButton
                            label="Delete comment"
                            size="sm"
                            className="comment__delete"
                            onClick={() => setCommentToDelete(comment)}
                          >
                            <Trash2 size={13} />
                          </IconButton>
                        ) : null}
                      </div>
                      <p className="comment__text">{comment.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {!task.archived ? (
              <div className="comment-composer">
                <Avatar user={user ? { displayName: user.displayName } : undefined} size="sm" />
                <div className="comment-composer__field">
                  <Textarea
                    rows={3}
                    placeholder="Add a comment. Markdown is not rendered."
                    value={commentBody}
                    onChange={(event) => setCommentBody(event.target.value)}
                    aria-label="New comment"
                  />
                  <FormAlert error={commentMutation.error} title="Could not add the comment" />
                  <div className="comment-composer__actions">
                    <span className="muted-text">{commentBody.length}/5000</span>
                    <Button
                      size="sm"
                      variant="primary"
                      loading={commentMutation.isPending}
                      disabled={!commentBody.trim() || commentBody.length > 5000}
                      onClick={() => commentMutation.mutate(commentBody.trim())}
                    >
                      Comment
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader eyebrow="Audit trail" title="Activity" />
            <ActivityList items={detail.activity} workspaceSlug={workspace.slug} />
          </Card>
        </div>

        <aside className="task-detail__side">
          <Card>
            <CardHeader eyebrow="Workflow" title="Status" />
            <Select
              aria-label="Change task status"
              value={task.status}
              disabled={task.archived || statusMutation.isPending}
              onChange={(event) => statusMutation.mutate(event.target.value as TaskStatus)}
            >
              {allowedStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </Select>
            <p className="panel-footnote">
              Allowed next steps from {statusLabel(task.status).toLowerCase()}:{" "}
              {TASK_TRANSITIONS[task.status].map(statusLabel).join(", ")}.
            </p>
            <FormAlert error={statusError} title="Could not change status" />
          </Card>

          <Card>
            <CardHeader eyebrow="Record" title="Details" />
            <dl className="definition-list definition-list--dense">
              <div>
                <dt>Assignee</dt>
                <dd className="definition-list__owner">
                  <Avatar user={task.assignee} size="xs" />
                  {task.assignee?.displayName ?? "Unassigned"}
                </dd>
              </div>
              <div>
                <dt>Reporter</dt>
                <dd className="definition-list__owner">
                  <Avatar user={task.reporter} size="xs" />
                  {task.reporter?.displayName ?? "System"}
                </dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{task.priority.toLowerCase()}</dd>
              </div>
              <div>
                <dt>Sprint</dt>
                <dd>{task.sprint?.name ?? "Backlog"}</dd>
              </div>
              <div>
                <dt>Due</dt>
                <dd
                  className={classNames(
                    isOverdue(task.dueDate, task.status) && "text-danger",
                  )}
                >
                  {task.dueDate ? dueLabel(task.dueDate, task.status) : "No due date"}
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatDateTime(task.createdAt)}</dd>
              </div>
              <div>
                <dt>Version</dt>
                <dd className="mono">{task.version}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader
              eyebrow="GitHub"
              title="Development"
              action={
                <Link
                  to={`/w/${workspace.slug}/github`}
                  className="text-link"
                  aria-label="Open GitHub settings"
                >
                  Settings <ExternalLink size={12} />
                </Link>
              }
            />
            <div className="development">
              <span className="eyebrow">
                <GitBranch size={12} /> Branches
              </span>
              {detail.branches.length === 0 ? (
                <p className="muted-text">No branches linked.</p>
              ) : (
                <ul className="development-list">
                  {detail.branches.map((branch) => (
                    <li key={branch.id}>
                      <span className="development-list__icon">
                        <GitBranch size={13} />
                      </span>
                      <span className="development-list__body">
                        <span className="mono">{branch.branchName}</span>
                        <small>{branch.repositoryFullName}</small>
                      </span>
                      {!task.archived ? (
                        <IconButton
                          label="Unlink branch"
                          size="sm"
                          onClick={() => unlinkBranchMutation.mutate(branch.id)}
                        >
                          <Trash2 size={13} />
                        </IconButton>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="development">
              <span className="eyebrow">
                <GitPullRequest size={12} /> Pull requests
              </span>
              {detail.pullRequests.length === 0 ? (
                <p className="muted-text">No pull requests linked.</p>
              ) : (
                <ul className="development-list">
                  {detail.pullRequests.map((pullRequest) => (
                    <li key={pullRequest.id}>
                      <span className={`pr-state pr-state--${pullRequest.state.toLowerCase()}`}>
                        <GitPullRequest size={13} />
                      </span>
                      <span className="development-list__body">
                        <span>
                          #{pullRequest.number} {pullRequest.title}
                        </span>
                        <small>
                          {pullRequest.headBranch} → {pullRequest.baseBranch}
                        </small>
                      </span>
                      {pullRequest.htmlUrl ? (
                        <a
                          href={pullRequest.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="icon-btn icon-btn--ghost icon-btn--sm"
                          aria-label="Open pull request on GitHub"
                        >
                          <ExternalLink size={13} />
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {repositories.length > 0 && !task.archived ? (
              <div className="development development--link">
                <span className="eyebrow">
                  <Link2 size={12} /> Link development
                </span>
                <div className="link-form">
                  <Select
                    aria-label="Branch repository"
                    value={branchRepoId}
                    onChange={(event) => setBranchRepoId(event.target.value)}
                  >
                    <option value="">Repository…</option>
                    {repositories.map((repository) => (
                      <option key={repository.id} value={repository.id}>
                        {repository.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    placeholder="feature/DEV-101-session-fixation"
                    value={branchName}
                    onChange={(event) => setBranchName(event.target.value)}
                    aria-label="Branch name"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Plus size={13} />}
                    onClick={() => branchMutation.mutate()}
                    loading={branchMutation.isPending}
                    disabled={!branchRepoId || !branchName.trim()}
                  >
                    Branch
                  </Button>
                </div>
                <div className="link-form">
                  <Select
                    aria-label="Pull request repository"
                    value={prRepoId}
                    onChange={(event) => setPrRepoId(event.target.value)}
                  >
                    <option value="">Repository…</option>
                    {repositories.map((repository) => (
                      <option key={repository.id} value={repository.id}>
                        {repository.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    type="number"
                    min={1}
                    placeholder="PR number"
                    value={prNumber}
                    onChange={(event) => setPrNumber(event.target.value)}
                    aria-label="Pull request number"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Plus size={13} />}
                    onClick={() => pullRequestMutation.mutate()}
                    loading={pullRequestMutation.isPending}
                    disabled={!prRepoId || !prNumber}
                  >
                    Pull request
                  </Button>
                </div>
                <p className="panel-footnote">
                  Demo repositories contain sample pull requests you can link by number.
                </p>
              </div>
            ) : (
              <p className="panel-footnote">
                Connect a repository in GitHub settings to link branches and pull requests.
              </p>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => archiveMutation.mutate(!task.archived)}
        title={task.archived ? `Restore ${task.key}?` : `Archive ${task.key}?`}
        description={
          task.archived
            ? "The task returns to the board with its current workflow status."
            : "Archived tasks leave the board but keep their comments, links and history. You can restore them later."
        }
        confirmLabel={task.archived ? "Restore task" : "Archive task"}
        tone="primary"
        loading={archiveMutation.isPending}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title={`Delete ${task.key}?`}
        description="Only backlog tasks without linked branches or pull requests can be deleted. The activity log keeps a record of the deletion."
        confirmLabel="Delete task"
        loading={deleteMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(commentToDelete)}
        onClose={() => setCommentToDelete(null)}
        onConfirm={() => {
          if (commentToDelete) deleteCommentMutation.mutate(commentToDelete.id);
        }}
        title="Delete this comment?"
        description="The comment disappears from the task. The surrounding activity record remains."
        confirmLabel="Delete comment"
        loading={deleteCommentMutation.isPending}
      />
    </div>
  );
}
