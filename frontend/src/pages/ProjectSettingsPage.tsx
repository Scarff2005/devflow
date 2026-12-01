import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Palette, Plus, Tag, Trash2, UserPlus, Users } from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { ProjectTabs } from "../components/ProjectTabs";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge, LabelChip, ProjectStatusBadge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { Button, IconButton } from "../components/ui/Button";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { Field, FormAlert, Input, Select, Textarea } from "../components/ui/Form";
import { ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle, useProject } from "../lib/hooks";
import { projectApi } from "../lib/api";
import type { Label, ProjectDetail, ProjectMember, ProjectStatus } from "../types/api";
import { PROJECT_STATUS_META } from "../lib/constants";
import { formatDate, toDateInput } from "../lib/format";

const LABEL_PRESETS = ["#EF6A6A", "#E8A33D", "#63B38C", "#5B9BD5", "#A692D8", "#9AA4B2"];

function ProjectDetailsForm({ detail }: { detail: ProjectDetail }) {
  const { workspace, members, refreshWorkspace, canManage } = useWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const project = detail.project;
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [ownerId, setOwnerId] = useState(String(project.owner.id));
  const [startDate, setStartDate] = useState(toDateInput(project.startDate));
  const [dueDate, setDueDate] = useState(toDateInput(project.dueDate));

  useEffect(() => {
    setName(project.name);
    setDescription(project.description ?? "");
    setStatus(project.status);
    setOwnerId(String(project.owner.id));
    setStartDate(toDateInput(project.startDate));
    setDueDate(toDateInput(project.dueDate));
  }, [project]);

  const update = useMutation({
    mutationFn: () =>
      projectApi.update(workspace.id, project.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        status,
        ownerId: Number(ownerId),
        startDate: startDate || null,
        dueDate: dueDate || null,
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(["project", workspace.id, project.id], result);
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "projects"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard", workspace.id] });
      refreshWorkspace();
      toast.success("Project settings saved");
    },
  });

  return (
    <Card>
      <CardHeader
        eyebrow="Project record"
        title="Details"
        description="These values appear across the board, sprints and analytics."
      />
      <FormAlert error={update.error} title="Could not save the project" />
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate();
        }}
      >
        <Field label="Project name" htmlFor="settings-name" required>
          <Input
            id="settings-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            disabled={!canManage}
          />
        </Field>
        <div className="form-row">
          <Field label="Key" htmlFor="settings-key" hint="The key is permanent; task keys depend on it.">
            <Input id="settings-key" value={project.key} disabled className="mono" />
          </Field>
          <Field label="Status" htmlFor="settings-status">
            <Select
              id="settings-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as ProjectStatus)}
              disabled={!canManage}
            >
              {(Object.keys(PROJECT_STATUS_META) as ProjectStatus[]).map((value) => (
                <option key={value} value={value}>
                  {PROJECT_STATUS_META[value].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="settings-description">
          <Textarea
            id="settings-description"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={!canManage}
          />
        </Field>
        <div className="form-row">
          <Field label="Owner" htmlFor="settings-owner">
            <Select
              id="settings-owner"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
              disabled={!canManage}
            >
              {members.map((member) => (
                <option key={member.user.id} value={member.user.id}>
                  {member.user.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Start date" htmlFor="settings-start">
            <Input
              id="settings-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Due date" htmlFor="settings-due">
            <Input
              id="settings-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              disabled={!canManage}
            />
          </Field>
        </div>
        <div className="form-actions">
          <span className="muted-text">
            Started {formatDate(project.startDate)} · due {formatDate(project.dueDate)}
          </span>
          {canManage ? (
            <Button type="submit" variant="primary" loading={update.isPending}>
              Save changes
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}

function LabelDialog({
  open,
  onClose,
  label,
}: {
  open: boolean;
  onClose: () => void;
  label?: Label | null;
}) {
  const { workspace } = useWorkspace();
  const { projectId } = useParams();
  const projectIdNumber = Number(projectId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [color, setColor] = useState(LABEL_PRESETS[0]);

  useEffect(() => {
    if (!open) return;
    setName(label?.name ?? "");
    setColor(label?.color ?? LABEL_PRESETS[0]);
  }, [open, label]);

  const save = useMutation({
    mutationFn: () =>
      label
        ? projectApi.updateLabel(workspace.id, projectIdNumber, label.id, { name, color })
        : projectApi.createLabel(workspace.id, projectIdNumber, { name, color }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["project", workspace.id, projectIdNumber],
      });
      toast.success(label ? "Label updated" : "Label created");
      onClose();
    },
  });

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      title={label ? "Edit label" : "New label"}
      description="Labels are project-specific and can be applied to any task."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => save.mutate()}
            loading={save.isPending}
            disabled={!name.trim()}
          >
            {label ? "Save label" : "Create label"}
          </Button>
        </>
      }
    >
      <FormAlert error={save.error} title="Could not save the label" />
      <div className="form">
        <Field label="Name" htmlFor="label-name" required>
          <Input
            id="label-name"
            placeholder="needs-design"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            autoFocus
          />
        </Field>
        <Field label="Colour" htmlFor="label-color" hint="Use a six-digit hex value.">
          <div className="color-field">
            <input
              id="label-color"
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              aria-label="Label colour"
            />
            <Input
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="mono"
              maxLength={7}
              aria-label="Label colour hex value"
            />
          </div>
        </Field>
        <div className="color-presets" aria-label="Suggested colours">
          {LABEL_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="color-presets__swatch"
              style={{ background: preset }}
              aria-label={`Use ${preset}`}
              onClick={() => setColor(preset)}
            />
          ))}
          <Palette size={14} className="muted-text" aria-hidden="true" />
        </div>
        <div>
          <span className="eyebrow">Preview</span>
          <div className="chip-row" style={{ marginTop: 8 }}>
            <LabelChip name={name || "label"} color={color} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function MembersCard({ detail }: { detail: ProjectDetail }) {
  const { workspace, members, canManage } = useWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [addUserId, setAddUserId] = useState("");
  const [removeTarget, setRemoveTarget] = useState<ProjectMember | null>(null);

  const projectMemberIds = new Set(detail.members.map((member) => member.user.id));
  const available = members.filter((member) => !projectMemberIds.has(member.user.id));

  const add = useMutation({
    mutationFn: () => projectApi.addMember(workspace.id, detail.project.id, Number(addUserId)),
    onSuccess: () => {
      setAddUserId("");
      void queryClient.invalidateQueries({
        queryKey: ["project", workspace.id, detail.project.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "projects"] });
      toast.success("Project member added");
    },
    onError: (error) => {
      toast.error(
        "Could not add the member",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const remove = useMutation({
    mutationFn: () =>
      projectApi.removeMember(workspace.id, detail.project.id, removeTarget?.user.id as number),
    onSuccess: () => {
      setRemoveTarget(null);
      void queryClient.invalidateQueries({
        queryKey: ["project", workspace.id, detail.project.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "projects"] });
      toast.success("Project member removed");
    },
    onError: (error) => {
      toast.error(
        "Could not remove the member",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  return (
    <Card>
      <CardHeader
        eyebrow="People"
        title={`Project members · ${detail.members.length}`}
        description="Everyone in the workspace can view the project. The project team is used in summaries."
      />
      <ul className="settings-member-list">
        {detail.members.map((member) => (
          <li key={member.id}>
            <Avatar user={member.user} size="sm" />
            <span className="settings-member-list__body">
              <strong>{member.user.displayName}</strong>
              <small>{member.user.email}</small>
            </span>
            {member.user.id === detail.project.owner.id ? (
              <Badge tone="accent">Owner</Badge>
            ) : canManage ? (
              <IconButton
                label={`Remove ${member.user.displayName} from the project`}
                size="sm"
                onClick={() => setRemoveTarget(member)}
              >
                <Trash2 size={13} />
              </IconButton>
            ) : null}
          </li>
        ))}
      </ul>

      {canManage ? (
        <div className="settings-add-member">
          <Select
            aria-label="Workspace member to add"
            value={addUserId}
            onChange={(event) => setAddUserId(event.target.value)}
          >
            <option value="">Add a workspace member…</option>
            {available.map((member) => (
              <option key={member.user.id} value={member.user.id}>
                {member.user.displayName} · {member.user.email}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            variant="secondary"
            icon={<UserPlus size={14} />}
            disabled={!addUserId}
            loading={add.isPending}
            onClick={() => add.mutate()}
          >
            Add
          </Button>
        </div>
      ) : null}
      <p className="panel-footnote">
        <Users size={12} /> A project member can be removed only if they are not the owner.
      </p>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => remove.mutate()}
        title={`Remove ${removeTarget?.user.displayName ?? "this member"}?`}
        description="They remain a workspace member and can still view the project. They are removed from the project team summary."
        confirmLabel="Remove member"
        loading={remove.isPending}
      />
    </Card>
  );
}

function LabelsCard({ detail }: { detail: ProjectDetail }) {
  const { workspace, canManage } = useWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Label | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Label | null>(null);

  const remove = useMutation({
    mutationFn: () => projectApi.deleteLabel(workspace.id, detail.project.id, deleteTarget?.id as number),
    onSuccess: () => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries({
        queryKey: ["project", workspace.id, detail.project.id],
      });
      toast.success("Label deleted");
    },
    onError: (error) => {
      toast.error(
        "Could not delete the label",
        error instanceof Error ? error.message : "The server rejected the deletion.",
      );
    },
  });

  return (
    <Card>
      <CardHeader
        eyebrow="Classification"
        title={`Labels · ${detail.labels.length}`}
        description="Labels help filter the board and scan work quickly. They are scoped to this project."
        action={
          canManage ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus size={14} />}
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              New label
            </Button>
          ) : null
        }
      />
      {detail.labels.length === 0 ? (
        <p className="muted-text">No labels yet. Labels such as bug, feature or tech-debt are a good start.</p>
      ) : (
        <ul className="label-settings">
          {detail.labels.map((label) => (
            <li key={label.id}>
              <LabelChip name={label.name} color={label.color} />
              <span className="mono muted-text">{label.color}</span>
              {canManage ? (
                <span className="label-settings__actions">
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setEditing(label);
                      setDialogOpen(true);
                    }}
                  >
                    Edit
                  </button>
                  <IconButton
                    label={`Delete ${label.name} label`}
                    size="sm"
                    onClick={() => setDeleteTarget(label)}
                  >
                    <Trash2 size={13} />
                  </IconButton>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <p className="panel-footnote">
        <Tag size={12} /> Deleting a label removes it from every task that uses it.
      </p>

      <LabelDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        label={editing}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => remove.mutate()}
        title={`Delete the “${deleteTarget?.name ?? "label"}” label?`}
        description="The label is removed from all tasks. This cannot be undone."
        confirmLabel="Delete label"
        loading={remove.isPending}
      />
    </Card>
  );
}

export function ProjectSettingsPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { workspace, canManage } = useWorkspace();
  const projectQuery = useProject(workspace.id, id);
  useDocumentTitle(projectQuery.data ? `${projectQuery.data.project.name} settings` : "Project settings");

  if (projectQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={0} panels={2} />
      </div>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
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

  const detail = projectQuery.data;
  const project = detail.project;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{project.key}</KeyChip>
            <ProjectStatusBadge status={project.status} />
            <span className="mono">Settings</span>
          </>
        }
        title="Project settings"
        description="Ownership, timeline, membership and labels for this project."
        actions={
          <Link
            to={`/w/${workspace.slug}/projects/${project.id}`}
            className="btn btn--secondary"
          >
            <ArrowLeft size={15} />
            <span>Back to project</span>
          </Link>
        }
      />

      <ProjectTabs workspaceSlug={workspace.slug} projectId={project.id} />

      {!canManage ? (
        <div className="inline-message inline-message--warning">
          Only workspace owners and project managers can change project settings. You can
          still view the configuration here.
        </div>
      ) : null}

      <div className="split split--settings">
        <ProjectDetailsForm detail={detail} />
        <MembersCard detail={detail} />
      </div>

      <LabelsCard detail={detail} />
    </div>
  );
}
