import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  FlaskConical,
  GitBranch,
  GitPullRequest,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Webhook,
} from "lucide-react";
import { PageHeader } from "../components/ui/Page";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { GitHubMark } from "../components/Brand";
import { Modal } from "../components/ui/Modal";
import { Field, FormAlert, Select } from "../components/ui/Form";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { githubApi } from "../lib/api";
import { formatShortDate } from "../lib/format";

function ConnectRepositoryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { workspace, projects, canManage } = useWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [projectId, setProjectId] = useState("");
  const [fullName, setFullName] = useState("");
  const availableQuery = useQuery({
    queryKey: ["github-available", workspace.id],
    queryFn: () => githubApi.availableRepositories(workspace.id),
    enabled: open && canManage,
    staleTime: 30_000,
  });

  const connect = useMutation({
    mutationFn: () => githubApi.connect(workspace.id, Number(projectId), fullName),
    onSuccess: (repository) => {
      void queryClient.invalidateQueries({ queryKey: ["repositories", workspace.id] });
      void queryClient.invalidateQueries({ queryKey: ["github-status", workspace.id] });
      void queryClient.invalidateQueries({ queryKey: ["github-available", workspace.id] });
      toast.success("Repository connected", repository.fullName);
      onClose();
    },
  });

  const options = (availableQuery.data ?? []).filter((repository) => !repository.connected);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!connect.isPending) onClose();
      }}
      title="Connect a repository"
      description="A repository belongs to one project. Task keys in branch and pull request titles link work automatically."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={connect.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => connect.mutate()}
            loading={connect.isPending}
            disabled={!projectId || !fullName}
          >
            Connect repository
          </Button>
        </>
      }
    >
      <FormAlert error={connect.error} title="Could not connect the repository" />
      <div className="form">
        <Field label="Project" htmlFor="connect-project" required>
          <Select
            id="connect-project"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
          >
            <option value="">Choose a project…</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.key} · {project.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="GitHub repository"
          htmlFor="connect-repo"
          required
          hint="Only repositories visible to the configured GitHub token are listed."
        >
          {availableQuery.isPending ? (
            <div className="loading-block">Loading repositories…</div>
          ) : availableQuery.isError ? (
            <ErrorState
              title="Could not list repositories"
              error={availableQuery.error}
              onRetry={() => void availableQuery.refetch()}
            />
          ) : (
            <Select
              id="connect-repo"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            >
              <option value="">Choose a repository…</option>
              {options.map((repository) => (
                <option key={repository.fullName} value={repository.fullName}>
                  {repository.fullName} · {repository.defaultBranch}
                  {repository.privateRepo ? " · private" : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {options.length === 0 && !availableQuery.isPending && !availableQuery.isError ? (
          <p className="muted-text">
            Every available repository is already connected, or the token cannot see any
            repositories. Disconnect one first, or check the backend configuration.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export function GithubSettingsPage() {
  useDocumentTitle("GitHub");
  const { workspace, canManage } = useWorkspace();
  const toast = useToast();
  const [connectOpen, setConnectOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const statusQuery = useQuery({
    queryKey: ["github-status", workspace.id],
    queryFn: () => githubApi.status(workspace.id),
  });
  const repositoriesQuery = useQuery({
    queryKey: ["repositories", workspace.id],
    queryFn: () => githubApi.repositories(workspace.id),
  });

  const status = statusQuery.data;
  const repositories = repositoriesQuery.data ?? [];
  const live = Boolean(status?.live);

  const copyWebhook = async () => {
    if (!status?.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(status.webhookUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy", "Select the URL and copy it manually.");
    }
  };

  if (statusQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={3} panels={2} />
      </div>
    );
  }

  if (statusQuery.isError) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Could not load GitHub status"
          error={statusQuery.error}
          onRetry={() => void statusQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Integrations"
        title="GitHub"
        description="Connect repositories, verify webhook delivery and bring pull request activity into the delivery record."
        actions={
          canManage ? (
            <Button
              variant="primary"
              icon={<Plus size={15} />}
              onClick={() => setConnectOpen(true)}
            >
              Connect repository
            </Button>
          ) : (
            <Badge tone="neutral">Managers connect repositories</Badge>
          )
        }
      />

      {status && !live ? (
        <div className="mode-banner mode-banner--demo">
          <span className="mode-banner__icon">
            <FlaskConical size={18} />
          </span>
          <div className="mode-banner__body">
            <strong>Demo mode</strong>
            <p>
              No GitHub API requests are made. The repositories, pull requests and webhook
              events shown here are simulated demo data and are labelled as such. Set
              <span className="mono"> GITHUB_TOKEN </span>
              and
              <span className="mono"> GITHUB_MODE=live </span>
              to use a real GitHub account.
            </p>
          </div>
          <Badge tone="warning">DEMO · NOT LIVE</Badge>
        </div>
      ) : (
        <div className="mode-banner mode-banner--live">
          <span className="mode-banner__icon">
            <ShieldCheck size={18} />
          </span>
          <div className="mode-banner__body">
            <strong>Live GitHub mode</strong>
            <p>
              GitHub API calls are enabled. Webhook payloads are verified with HMAC-SHA256
              before processing, and duplicate deliveries are ignored.
            </p>
          </div>
          <Badge tone="success">LIVE</Badge>
        </div>
      )}

      {status ? (
        <div className="integration-strip">
          <div>
            <span className="eyebrow">Mode</span>
            <strong>{status.mode.toUpperCase()}</strong>
          </div>
          <div>
            <span className="eyebrow">API token</span>
            <strong>{status.tokenConfigured ? "Configured" : "Not set"}</strong>
          </div>
          <div>
            <span className="eyebrow">Webhook secret</span>
            <strong>{status.webhookSecretConfigured ? "Configured" : "Not set"}</strong>
          </div>
          <div>
            <span className="eyebrow">Repositories</span>
            <strong>{status.repositoryCount}</strong>
          </div>
          <div className="integration-strip__webhook">
            <span className="eyebrow">Webhook endpoint</span>
            <span className="mono">{status.webhookUrl ?? "—"}</span>
            <Button
              size="sm"
              variant="ghost"
              icon={copied ? <Check size={13} /> : <Copy size={13} />}
              onClick={copyWebhook}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      ) : null}

      {repositoriesQuery.isPending ? (
        <div className="card">
          <div className="loading-block">Loading repositories…</div>
        </div>
      ) : repositoriesQuery.isError ? (
        <ErrorState
          title="Could not load repositories"
          error={repositoriesQuery.error}
          onRetry={() => void repositoriesQuery.refetch()}
        />
      ) : repositories.length === 0 ? (
        <Card>
          <EmptyState
            icon={<GitBranch size={20} />}
            title="No repositories connected"
            description={
              live
                ? "Connect a GitHub repository to bring pull requests and webhook events into this workspace."
                : "Connect one of the sample repositories to explore how pull requests and task linking work. This is demo data only."
            }
            action={
              canManage ? (
                <Button variant="primary" icon={<Plus size={15} />} onClick={() => setConnectOpen(true)}>
                  Connect repository
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="repo-grid">
          {repositories.map((repository) => (
            <article key={repository.id} className="repo-card">
              <div className="repo-card__head">
                <span className="repo-card__mark">
                  <GitHubMark size={18} />
                </span>
                <div className="repo-card__identity">
                  <strong>{repository.name}</strong>
                  <span className="mono">{repository.ownerLogin}</span>
                </div>
                {repository.demo ? <Badge tone="warning">Demo</Badge> : <Badge tone="success">Live</Badge>}
              </div>
              <div className="repo-card__meta">
                <span>
                  <GitPullRequest size={13} /> {repository.openPullRequests} open PRs
                </span>
                <span>
                  <GitBranch size={13} /> {repository.defaultBranch}
                </span>
                <span>
                  <Link2 size={13} /> {repository.projectKey}
                </span>
              </div>
              <div className="repo-card__badges">
                <Badge tone={repository.webhookConfigured ? "success" : "neutral"}>
                  <Webhook size={11} /> {repository.webhookConfigured ? "Webhook configured" : "No webhook"}
                </Badge>
                <Badge tone="neutral">{repository.privateRepo ? "Private" : "Public"}</Badge>
              </div>
              <div className="repo-card__footer">
                <span className="muted-text">
                  Connected {formatShortDate(repository.createdAt)}
                </span>
                <Link
                  to={`/w/${workspace.slug}/github/repositories/${repository.id}`}
                  className="text-link"
                >
                  Open repository <ArrowRight size={13} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="split">
        <Card>
          <CardHeader
            eyebrow="How linking works"
            title="Task keys connect the delivery trail"
            description="DevFlow matches task keys such as DEV-101 in pull request titles and branch names."
          />
          <ol className="how-list">
            <li>
              <span className="how-list__num mono">01</span>
              <div>
                <strong>Name the branch for the task</strong>
                <p>
                  Use a key in the branch name, for example{" "}
                  <span className="mono">feature/DEV-101-session-fixation</span>.
                </p>
              </div>
            </li>
            <li>
              <span className="how-list__num mono">02</span>
              <div>
                <strong>Open a pull request</strong>
                <p>
                  The webhook processor links the pull request to the matching task in the
                  repository's project. Keys in other projects are not guessed.
                </p>
              </div>
            </li>
            <li>
              <span className="how-list__num mono">03</span>
              <div>
                <strong>Merge or close</strong>
                <p>
                  A merged pull request completes the linked task and records the event.
                  Duplicate GitHub deliveries are ignored by delivery ID.
                </p>
              </div>
            </li>
          </ol>
        </Card>

        <Card>
          <CardHeader
            eyebrow="Webhook safety"
            title="What the server checks"
            description="Webhooks are an untrusted entry point. They are treated as such."
          />
          <ul className="check-list">
            <li>
              <ShieldCheck size={15} />
              <span>
                Every payload is signed with <span className="mono">X-Hub-Signature-256</span> and
                checked with a constant-time HMAC-SHA256 comparison.
              </span>
            </li>
            <li>
              <RefreshCw size={15} />
              <span>
                Deliveries are idempotent by <span className="mono">X-GitHub-Delivery</span>. A
                repeated event updates status, not task history.
              </span>
            </li>
            <li>
              <Lock size={15} />
              <span>
                Tokens and webhook secrets come from the backend environment. They are never
                sent to this browser.
              </span>
            </li>
            <li>
              <Unplug size={15} />
              <span>
                In demo mode, no outbound GitHub call is attempted. Simulated events carry a
                demo delivery ID and a visible Demo label.
              </span>
            </li>
          </ul>
          <p className="panel-footnote">
            <ExternalLink size={12} /> See <span className="mono">docs/GITHUB_INTEGRATION.md</span>{" "}
            for the full setup, including the public tunnel requirement for live webhooks.
          </p>
        </Card>
      </div>

      <ConnectRepositoryDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
