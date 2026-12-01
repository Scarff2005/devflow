import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Check,
  FolderKanban,
  LogOut,
  Plus,
  Users,
} from "lucide-react";
import { Brand } from "../components/Brand";
import { Avatar } from "../components/ui/Avatar";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/StateViews";
import { Field, FormAlert, Input, Textarea } from "../components/ui/Form";
import { useSession } from "../context/SessionContext";
import { useToast } from "../context/ToastContext";
import { workspaceApi } from "../lib/api";
import { useDocumentTitle } from "../lib/hooks";
import { roleLabel } from "../lib/format";
import { ROLE_META } from "../lib/constants";

function CreateWorkspaceDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const session = useSession();
  const navigate = useNavigate();
  const toast = useToast();

  const close = () => {
    if (submitting) return;
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!name.trim()) {
      setError(new Error("Give the workspace a name."));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const workspace = await workspaceApi.create({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      await session.refresh();
      toast.success("Workspace created", `${workspace.name} is ready.`);
      navigate(`/w/${workspace.slug}/dashboard`);
    } catch (caught) {
      setError(caught);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Create a workspace"
      description="A workspace groups projects, people and delivery history."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={submitting}>
            Create workspace
          </Button>
        </>
      }
    >
      <FormAlert error={error} title="Could not create workspace" />
      <div className="form">
        <Field label="Workspace name" htmlFor="workspace-name" required>
          <Input
            id="workspace-name"
            placeholder="Northstar Labs"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Description" htmlFor="workspace-description" hint="Optional. What does this team ship?">
          <Textarea
            id="workspace-description"
            rows={3}
            placeholder="Platform and product engineering for Northstar."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}

export function WorkspaceSelectPage() {
  useDocumentTitle("Workspaces");
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: workspaceApi.list,
  });

  useEffect(() => {
    if (searchParams.get("create") === "1") setCreateOpen(true);
  }, [searchParams]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="chooser">
      <header className="chooser__top">
        <Brand />
        <div className="chooser__account">
          <span className="chooser__signed-in">
            <Avatar name={user?.displayName} size="sm" />
            <span>
              <strong>{user?.displayName}</strong>
              <small>{user?.email}</small>
            </span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            icon={<LogOut size={14} />}
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        </div>
      </header>

      <main className="chooser__main">
        <div className="chooser__intro">
          <span className="eyebrow">Workspace directory</span>
          <h1>Choose where to work</h1>
          <p>
            Each workspace has its own projects, members and GitHub connections. Your
            access is scoped to the workspaces listed here.
          </p>
        </div>

        {workspacesQuery.isPending ? (
          <div className="workspace-grid">
            {Array.from({ length: 3 }, (_, index) => (
              <Card key={index} className="workspace-card workspace-card--loading">
                <Skeleton width={38} height={38} />
                <Skeleton width="55%" height={20} className="skeleton--gap" />
                <Skeleton width="85%" height={12} />
                <Skeleton width="45%" height={12} />
              </Card>
            ))}
          </div>
        ) : workspacesQuery.isError ? (
          <ErrorState
            title="Could not load your workspaces"
            error={workspacesQuery.error}
            onRetry={() => void workspacesQuery.refetch()}
          />
        ) : (workspacesQuery.data ?? []).length === 0 ? (
          <Card className="chooser__empty">
            <EmptyState
              icon={<Building2 size={20} />}
              title="You are not in a workspace yet"
              description="Create your first workspace to start planning projects and inviting the team."
              action={
                <Button variant="primary" icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                  Create a workspace
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="workspace-grid">
            {(workspacesQuery.data ?? []).map((workspace) => (
              <Link
                key={workspace.id}
                to={`/w/${workspace.slug}/dashboard`}
                className="workspace-card"
              >
                <div className="workspace-card__top">
                  <span className="workspace-card__mark" aria-hidden="true">
                    {workspace.name.slice(0, 1).toUpperCase()}
                  </span>
                  <Badge tone={ROLE_META[workspace.currentUserRole].tone}>
                    {roleLabel(workspace.currentUserRole)}
                  </Badge>
                </div>
                <div className="workspace-card__body">
                  <h2>{workspace.name}</h2>
                  <p>{workspace.description || "No description yet."}</p>
                </div>
                <div className="workspace-card__meta">
                  <span>
                    <Users size={13} /> {workspace.memberCount} members
                  </span>
                  <span>
                    <FolderKanban size={13} /> {workspace.projectCount} projects
                  </span>
                </div>
                <div className="workspace-card__footer">
                  <span className="mono">/{workspace.slug}</span>
                  <span className="workspace-card__enter">
                    Enter <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            ))}

            <button
              type="button"
              className="workspace-card workspace-card--new"
              onClick={() => setCreateOpen(true)}
            >
              <span className="workspace-card__new-icon">
                <Plus size={18} />
              </span>
              <h2>New workspace</h2>
              <p>Start a separate space for another team, client or product line.</p>
            </button>
          </div>
        )}

        <div className="chooser__note">
          <Check size={14} aria-hidden="true" />
          <span>
            Workspace isolation is enforced on the server. A workspace you cannot access
            will not appear here, even if you know its ID.
          </span>
        </div>
      </main>

      <CreateWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <footer className="chooser__footer">
        <span className="mono">DEVFLOW v0.1.0 · LOCAL</span>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            toast.info("Local build", "This instance runs against your local SQL Server.");
          }}
        >
          About this build
        </button>
      </footer>
    </div>
  );
}
