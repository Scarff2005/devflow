import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  Check,
  ScrollText,
  Users,
} from "lucide-react";
import { PageHeader, Pagination } from "../components/ui/Page";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge, RoleBadge } from "../components/ui/Badge";
import { GitHubMark } from "../components/Brand";
import { Button } from "../components/ui/Button";
import { Field, FormAlert, Input, Textarea } from "../components/ui/Form";
import { ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useSession } from "../context/SessionContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { githubApi, workspaceApi } from "../lib/api";
import { formatDate, formatDateTime, humanize, roleLabel } from "../lib/format";

export function WorkspaceSettingsPage() {
  useDocumentTitle("Workspace settings");
  const { workspace, membership, members, projects, canOwn } = useWorkspace();
  const session = useSession();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description ?? "");
  const [auditPage, setAuditPage] = useState(0);

  const detailQuery = useQuery({
    queryKey: ["workspace", workspace.id, "detail"],
    queryFn: () => workspaceApi.get(workspace.id),
  });
  const auditQuery = useQuery({
    queryKey: ["workspace", workspace.id, "audit", auditPage],
    queryFn: () => workspaceApi.auditLogs(workspace.id, auditPage, 12),
    enabled: canOwn,
  });
  const githubQuery = useQuery({
    queryKey: ["github-status", workspace.id],
    queryFn: () => githubApi.status(workspace.id),
  });

  const detail = detailQuery.data ?? workspace;

  useEffect(() => {
    setName(detail.name);
    setDescription(detail.description ?? "");
  }, [detail]);

  const update = useMutation({
    mutationFn: () =>
      workspaceApi.update(workspace.id, {
        name: name.trim(),
        description: description.trim() || undefined,
      }),
    onSuccess: async (result) => {
      queryClient.setQueryData(["workspace", workspace.id, "detail"], result);
      await session.refresh();
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      toast.success("Workspace updated");
    },
  });

  if (detailQuery.isError) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Could not load workspace settings"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const roles = ["WORKSPACE_OWNER", "PROJECT_MANAGER", "DEVELOPER"] as const;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Workspace"
        title="Workspace settings"
        description="Identity, members and the audit trail for this workspace. Only the workspace owner can change these values."
        actions={
          <>
            <Link to={`/w/${workspace.slug}/team`} className="btn btn--secondary">
              <Users size={15} />
              <span>Team</span>
            </Link>
            <Link to={`/w/${workspace.slug}/dashboard`} className="btn btn--ghost">
              <ArrowLeft size={15} />
              <span>Dashboard</span>
            </Link>
          </>
        }
      />

      {!canOwn ? (
        <div className="inline-message inline-message--warning">
          You are signed in as {roleLabel(membership.role)}. Workspace identity and audit
          logs can be changed or read only by the workspace owner.
        </div>
      ) : null}

      <div className="split split--settings">
        <Card>
          <CardHeader
            eyebrow="Identity"
            title="Workspace details"
            description="The name appears throughout the app and on invitations."
          />
          <FormAlert error={update.error} title="Could not save the workspace" />
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              if (canOwn) update.mutate();
            }}
          >
            <Field label="Workspace name" htmlFor="workspace-settings-name" required>
              <Input
                id="workspace-settings-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={!canOwn}
                required
              />
            </Field>
            <Field
              label="Description"
              htmlFor="workspace-settings-description"
              hint="What does this workspace own? Keep it short and useful."
            >
              <Textarea
                id="workspace-settings-description"
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                disabled={!canOwn}
              />
            </Field>
            <Field label="Workspace URL slug" htmlFor="workspace-settings-slug" hint="Assigned when the workspace is created.">
              <Input
                id="workspace-settings-slug"
                value={`/${detail.slug}`}
                disabled
                className="mono"
              />
            </Field>
            <div className="form-actions">
              <span className="muted-text">
                <Building2 size={12} /> Created {formatDate(detail.createdAt)}
              </span>
              {canOwn ? (
                <Button type="submit" variant="primary" loading={update.isPending}>
                  Save workspace
                </Button>
              ) : null}
            </div>
          </form>
        </Card>

        <div className="settings-side">
          <Card>
            <CardHeader eyebrow="At a glance" title="Workspace facts" />
            <dl className="definition-list definition-list--dense">
              <div>
                <dt>Owner</dt>
                <dd className="definition-list__owner">
                  <strong>{detail.owner.displayName}</strong>
                </dd>
              </div>
              <div>
                <dt>Members</dt>
                <dd>{members.length}</dd>
              </div>
              <div>
                <dt>Projects</dt>
                <dd>{projects.length}</dd>
              </div>
              <div>
                <dt>Your role</dt>
                <dd>
                  <RoleBadge role={membership.role} />
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatDate(detail.createdAt)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader
              eyebrow="Access mix"
              title="Roles"
              action={
                <Link to={`/w/${workspace.slug}/team`} className="text-link">
                  Manage
                </Link>
              }
            />
            <ul className="role-summary">
              {roles.map((role) => (
                <li key={role}>
                  <RoleBadge role={role} />
                  <span className="mono">
                    {members.filter((member) => member.role === role).length}
                  </span>
                </li>
              ))}
            </ul>
            <p className="panel-footnote">
              Owners manage workspace settings and invitations. Project managers manage
              projects, sprints and repositories. Developers deliver work on the board.
            </p>
          </Card>

          <Card>
            <CardHeader eyebrow="Integration" title="GitHub" />
            {githubQuery.isPending ? (
              <div className="loading-block">Checking GitHub…</div>
            ) : githubQuery.isError ? (
              <p className="muted-text">GitHub status is unavailable.</p>
            ) : (
              <>
                <div className="integration-mini">
                  <GitHubMark size={16} />
                  <span>
                    {githubQuery.data?.live ? "Live mode" : "Demo mode"} ·{" "}
                    {githubQuery.data?.repositoryCount ?? 0} repositories
                  </span>
                  <Badge tone={githubQuery.data?.live ? "success" : "warning"}>
                    {githubQuery.data?.mode?.toUpperCase()}
                  </Badge>
                </div>
                <Link to={`/w/${workspace.slug}/github`} className="btn btn--secondary btn--sm">
                  GitHub settings
                </Link>
              </>
            )}
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          eyebrow="Accountability"
          title="Audit log"
          description="Authentication events and administrative changes recorded for this workspace."
          action={<ScrollText size={16} className="muted-text" />}
        />
        {!canOwn ? (
          <p className="muted-text">The audit log is visible only to the workspace owner.</p>
        ) : auditQuery.isPending ? (
          <PageSkeleton metrics={0} panels={1} />
        ) : auditQuery.isError ? (
          <ErrorState
            title="Could not load the audit log"
            error={auditQuery.error}
            onRetry={() => void auditQuery.refetch()}
          />
        ) : auditQuery.data.content.length === 0 ? (
          <p className="muted-text">No audit events have been recorded for this workspace yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Details</th>
                  <th>Actor</th>
                  <th>IP address</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {auditQuery.data.content.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <Badge tone="neutral">{humanize(entry.eventType)}</Badge>
                    </td>
                    <td>{entry.details ?? "—"}</td>
                    <td>{entry.actor?.displayName ?? "System"}</td>
                    <td>
                      <span className="mono muted-text">{entry.ipAddress ?? "—"}</span>
                    </td>
                    <td className="muted-text">
                      <span className="table-processed">
                        <Check size={12} /> {formatDateTime(entry.createdAt)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {auditQuery.data ? (
          <Pagination
            page={auditQuery.data.page}
            totalPages={auditQuery.data.totalPages}
            totalElements={auditQuery.data.totalElements}
            onChange={setAuditPage}
            noun="events"
          />
        ) : null}
      </Card>
    </div>
  );
}
