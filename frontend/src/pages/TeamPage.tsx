import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Check,
  Copy,
  Mail,
  MailPlus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { PageHeader } from "../components/ui/Page";
import { Card, CardHeader } from "../components/ui/Card";
import { Avatar } from "../components/ui/Avatar";
import { Badge, RoleBadge } from "../components/ui/Badge";
import { Button, IconButton } from "../components/ui/Button";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { Field, FormAlert, Input, Select } from "../components/ui/Form";
import { EmptyState, ErrorState } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useSession } from "../context/SessionContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { workspaceApi } from "../lib/api";
import type { Invitation, Member, WorkspaceRole } from "../types/api";
import { classNames, formatDate, relativeTime } from "../lib/format";

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkspaceRole>("DEVELOPER");
  const [created, setCreated] = useState<Invitation | null>(null);
  const [copied, setCopied] = useState(false);

  const invite = useMutation({
    mutationFn: () => workspaceApi.invite(workspace.id, { email: email.trim(), role }),
    onSuccess: (invitation) => {
      setCreated(invitation);
      void queryClient.invalidateQueries({
        queryKey: ["workspace", workspace.id, "invitations"],
      });
      toast.success("Invitation created", "Share the single-use link with the invitee.");
    },
  });

  const close = () => {
    if (invite.isPending) return;
    setCreated(null);
    setEmail("");
    setRole("DEVELOPER");
    setCopied(false);
    invite.reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={created ? "Invitation ready" : "Invite someone"}
      description={
        created
          ? "Send this link directly. It expires automatically and can be revoked from the team page."
          : "Invitations are single-use, tied to the email address, and expire after seven days."
      }
      size="sm"
      footer={
        created ? (
          <Button variant="primary" onClick={close}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close} disabled={invite.isPending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => invite.mutate()}
              loading={invite.isPending}
              disabled={!email.trim()}
            >
              Create invitation
            </Button>
          </>
        )
      }
    >
      {created ? (
        <div className="invite-result">
          <div className="invite-result__head">
            <ShieldCheck size={16} />
            <p>
              Invite for <strong>{created.email}</strong> as {created.role.replace("_", " ").toLowerCase()}.
            </p>
          </div>
          <div className="invite-result__url mono">{created.inviteUrl}</div>
          <div className="invite-result__actions">
            <Button
              size="sm"
              variant="secondary"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={async () => {
                const ok = await copyText(created.inviteUrl);
                setCopied(ok);
                if (!ok) toast.error("Could not copy", "Select the link and copy it manually.");
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
            <span className="muted-text">Expires {formatDate(created.expiresAt)}</span>
          </div>
        </div>
      ) : (
        <>
          <FormAlert error={invite.error} title="Could not create the invitation" />
          <div className="form">
            <Field label="Email address" htmlFor="invite-email" required>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@company.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoFocus
              />
            </Field>
            <Field
              label="Workspace role"
              htmlFor="invite-role"
              hint="Only the workspace owner can manage members. There is one owner per workspace."
            >
              <Select
                id="invite-role"
                value={role}
                onChange={(event) => setRole(event.target.value as WorkspaceRole)}
              >
                <option value="DEVELOPER">Developer</option>
                <option value="PROJECT_MANAGER">Project manager</option>
              </Select>
            </Field>
          </div>
        </>
      )}
    </Modal>
  );
}

export function TeamPage() {
  useDocumentTitle("Team");
  const { workspace, members, canOwn, canManage } = useWorkspace();
  const { user } = useSession();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const invitationsQuery = useQuery({
    queryKey: ["workspace", workspace.id, "invitations"],
    queryFn: () => workspaceApi.invitations(workspace.id),
    enabled: canOwn,
  });

  const roleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: number; role: WorkspaceRole }) =>
      workspaceApi.changeRole(workspace.id, memberId, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "members"] });
      toast.success("Role updated");
    },
    onError: (error) => {
      toast.error(
        "Could not change the role",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: number) => workspaceApi.removeMember(workspace.id, memberId),
    onSuccess: () => {
      setRemoveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "detail"] });
      toast.success("Member removed from the workspace");
    },
    onError: (error) => {
      toast.error(
        "Could not remove the member",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (invitationId: number) =>
      workspaceApi.revokeInvitation(workspace.id, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["workspace", workspace.id, "invitations"],
      });
      toast.success("Invitation revoked");
    },
  });

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return members;
    return members.filter((member) =>
      `${member.user.displayName} ${member.user.email} ${member.user.jobTitle ?? ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [members, search]);

  const ownerCount = members.filter((member) => member.role === "WORKSPACE_OWNER").length;
  const invitations = invitationsQuery.data ?? [];

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Workspace directory"
        title="Team"
        description={`${members.length} ${members.length === 1 ? "person" : "people"} in ${workspace.name}. Roles are enforced on the server for every request.`}
        actions={
          <>
            {canOwn ? (
              <Button
                variant="primary"
                icon={<UserPlus size={15} />}
                onClick={() => setInviteOpen(true)}
              >
                Invite people
              </Button>
            ) : canManage ? (
              <Link to={`/w/${workspace.slug}/settings`} className="btn btn--secondary">
                <Settings size={15} />
                <span>Workspace settings</span>
              </Link>
            ) : null}
          </>
        }
      />

      <div className="metric-grid">
        <div className="metric">
          <div className="metric__top">
            <span className="metric__label">Members</span>
            <Users size={16} className="metric__icon" />
          </div>
          <div className="metric__value">{members.length}</div>
          <div className="metric__hint">{ownerCount} workspace owner</div>
        </div>
        <div className="metric">
          <div className="metric__top">
            <span className="metric__label">Managers</span>
            <ShieldCheck size={16} className="metric__icon" />
          </div>
          <div className="metric__value">
            {members.filter((member) => member.role !== "DEVELOPER").length}
          </div>
          <div className="metric__hint">Can manage projects and sprints</div>
        </div>
        <div className="metric">
          <div className="metric__top">
            <span className="metric__label">Developers</span>
            <Users size={16} className="metric__icon" />
          </div>
          <div className="metric__value">
            {members.filter((member) => member.role === "DEVELOPER").length}
          </div>
          <div className="metric__hint">Deliver work on the board</div>
        </div>
        <div className="metric">
          <div className="metric__top">
            <span className="metric__label">Pending invites</span>
            <MailPlus size={16} className="metric__icon" />
          </div>
          <div className="metric__value">{canOwn ? invitations.length : "—"}</div>
          <div className="metric__hint">{canOwn ? "Awaiting acceptance" : "Owner-only view"}</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar__search">
          <Search size={15} className="toolbar__search-icon" aria-hidden="true" />
          <input
            className="input"
            placeholder="Search the team"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search team members"
          />
        </div>
        <span className="toolbar__spacer" />
        <span className="toolbar__count">
          {filtered.length} of {members.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users size={20} />}
            title={search ? "No members match that search" : "No members"}
            description={
              search
                ? "Try a name, email address or job title."
                : "Invite the first person to this workspace."
            }
            action={
              canOwn ? (
                <Button variant="primary" icon={<UserPlus size={15} />} onClick={() => setInviteOpen(true)}>
                  Invite someone
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="team-grid">
          {filtered.map((member) => {
            const isSelf = member.user.id === user?.id;
            return (
              <div key={member.id} className="team-card">
                <div className="team-card__head">
                  <Avatar user={member.user} size="lg" />
                  <div className="team-card__identity">
                    <strong>
                      {member.user.displayName}
                      {isSelf ? <span className="team-card__you">you</span> : null}
                    </strong>
                    <span>{member.user.jobTitle || "No job title"}</span>
                    <a href={`mailto:${member.user.email}`}>{member.user.email}</a>
                  </div>
                </div>
                <div className="team-card__meta">
                  <RoleBadge role={member.role} />
                  <span className="muted-text">Joined {formatDate(member.joinedAt)}</span>
                </div>
                {canOwn && member.role !== "WORKSPACE_OWNER" && !isSelf ? (
                  <div className="team-card__actions">
                    <Select
                      aria-label={`Change role for ${member.user.displayName}`}
                      value={member.role}
                      onChange={(event) =>
                        roleMutation.mutate({
                          memberId: member.user.id,
                          role: event.target.value as WorkspaceRole,
                        })
                      }
                      disabled={roleMutation.isPending}
                    >
                      <option value="DEVELOPER">Developer</option>
                      <option value="PROJECT_MANAGER">Project manager</option>
                    </Select>
                    <IconButton
                      label={`Remove ${member.user.displayName} from the workspace`}
                      size="sm"
                      onClick={() => setRemoveTarget(member)}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {canOwn ? (
        <Card>
          <CardHeader
            eyebrow="Access pipeline"
            title={`Pending invitations · ${invitations.length}`}
            description="Invitations are single-use and expire after seven days. Share the link directly with the person named below."
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<Mail size={14} />}
                onClick={() => setInviteOpen(true)}
              >
                New invitation
              </Button>
            }
          />
          {invitationsQuery.isPending ? (
            <div className="loading-block">Loading invitations…</div>
          ) : invitationsQuery.isError ? (
            <ErrorState
              title="Could not load invitations"
              error={invitationsQuery.error}
              onRetry={() => void invitationsQuery.refetch()}
            />
          ) : invitations.length === 0 ? (
            <EmptyState
              icon={<MailPlus size={18} />}
              title="No pending invitations"
              description="Invite a colleague to give them access to this workspace."
              compact
            />
          ) : (
            <ul className="invitation-list">
              {invitations.map((invitation) => (
                <li key={invitation.id}>
                  <span className="invitation-list__icon">
                    <Mail size={14} />
                  </span>
                  <span className="invitation-list__body">
                    <strong>{invitation.email}</strong>
                    <small>
                      {invitation.role.replace("_", " ").toLowerCase()} · expires{" "}
                      {relativeTime(invitation.expiresAt)}
                    </small>
                  </span>
                  <span className={classNames("mono", "invitation-list__url")}>
                    {invitation.inviteUrl.replace(/^https?:\/\/[^/]+/, "")}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={copiedId === invitation.id ? <Check size={13} /> : <Copy size={13} />}
                    onClick={async () => {
                      const ok = await copyText(invitation.inviteUrl);
                      if (ok) {
                        setCopiedId(invitation.id);
                        window.setTimeout(() => setCopiedId(null), 2000);
                      } else {
                        toast.error("Could not copy", "Select the link and copy it manually.");
                      }
                    }}
                  >
                    {copiedId === invitation.id ? "Copied" : "Copy"}
                  </Button>
                  <IconButton
                    label="Revoke invitation"
                    size="sm"
                    onClick={() => revokeMutation.mutate(invitation.id)}
                  >
                    <Trash2 size={13} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
          <p className="panel-footnote">
            <Badge tone="neutral">Owner only</Badge> Pending invitations are visible only to the
            workspace owner.
          </p>
        </Card>
      ) : null}

      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && removeMutation.mutate(removeTarget.user.id)}
        title={`Remove ${removeTarget?.user.displayName ?? "this person"} from the workspace?`}
        description="They lose access to every project in this workspace. Their historical activity remains attributed to them."
        confirmLabel="Remove from workspace"
        loading={removeMutation.isPending}
      />
    </div>
  );
}
