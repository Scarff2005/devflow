import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  GitBranch,
  GitMerge,
  GitPullRequest,
  RefreshCw,
  Trash2,
  Webhook,
} from "lucide-react";
import { PageHeader, KeyChip } from "../components/ui/Page";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/Modal";
import { EmptyState, ErrorState, PageSkeleton } from "../components/ui/StateViews";
import { GitHubMark } from "../components/Brand";
import { useWorkspace } from "../context/WorkspaceContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { githubApi } from "../lib/api";
import { invalidateProjectWork } from "../lib/invalidation";
import type { WebhookStatus } from "../types/api";
import { classNames, formatDateTime, relativeTime } from "../lib/format";

const WEBHOOK_TONE: Record<WebhookStatus, "info" | "success" | "neutral" | "danger"> = {
  RECEIVED: "info",
  PROCESSED: "success",
  IGNORED: "neutral",
  FAILED: "danger",
};

export function RepositoryPage() {
  const { repositoryId } = useParams();
  const repositoryIdNumber = Number(repositoryId);
  const { workspace, canManage } = useWorkspace();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [simulatingId, setSimulatingId] = useState<number | null>(null);

  const detailQuery = useQuery({
    queryKey: ["repository", workspace.id, repositoryIdNumber],
    queryFn: () => githubApi.repository(workspace.id, repositoryIdNumber),
    enabled: Boolean(repositoryIdNumber),
  });

  const repository = detailQuery.data?.repository;
  useDocumentTitle(repository ? repository.fullName : "Repository");

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: ["repository", workspace.id, repositoryIdNumber],
    });
    void queryClient.invalidateQueries({ queryKey: ["repositories", workspace.id] });
    void queryClient.invalidateQueries({ queryKey: ["github-status", workspace.id] });
  };

  const syncMutation = useMutation({
    mutationFn: () => githubApi.sync(workspace.id, repositoryIdNumber),
    onSuccess: (result) => {
      invalidate();
      toast.success("Repository synchronised", result.message);
    },
    onError: (error) => {
      toast.error(
        "Could not synchronise",
        error instanceof Error ? error.message : "The GitHub request failed.",
      );
    },
  });

  const webhookMutation = useMutation({
    mutationFn: () => githubApi.configureWebhook(workspace.id, repositoryIdNumber),
    onSuccess: () => {
      invalidate();
      toast.success("Webhook configured", "GitHub will now sign delivery payloads for DevFlow.");
    },
    onError: (error) => {
      toast.error(
        "Could not configure the webhook",
        error instanceof Error ? error.message : "The GitHub request failed.",
      );
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () => githubApi.disconnect(workspace.id, repositoryIdNumber),
    onSuccess: () => {
      invalidate();
      toast.success("Repository disconnected");
      navigate(`/w/${workspace.slug}/github`);
    },
    onError: (error) => {
      toast.error(
        "Could not disconnect the repository",
        error instanceof Error ? error.message : "The server rejected the change.",
      );
    },
  });

  const simulateMutation = useMutation({
    mutationFn: (number: number) =>
      githubApi.demoEvent(workspace.id, repositoryIdNumber, number, "merged"),
    onSuccess: (receipt) => {
      setSimulatingId(null);
      invalidate();
      if (repository) {
        invalidateProjectWork(queryClient, workspace.id, repository.projectId);
      }
      toast.success("Demo event processed", `Receipt ${receipt.deliveryId} · ${receipt.status}`);
    },
    onError: (error) => {
      setSimulatingId(null);
      toast.error(
        "Could not simulate the event",
        error instanceof Error ? error.message : "The server rejected the event.",
      );
    },
  });

  if (detailQuery.isPending) {
    return (
      <div className="page-stack">
        <PageSkeleton metrics={4} panels={2} />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data || !repository) {
    return (
      <div className="page-stack">
        <ErrorState
          title="Repository not found"
          error={detailQuery.error ?? new Error("This repository is not connected to the workspace.")}
          onRetry={() => void detailQuery.refetch()}
        />
        <Link to={`/w/${workspace.slug}/github`} className="text-link">
          Back to GitHub settings
        </Link>
      </div>
    );
  }

  const detail = detailQuery.data;
  const live = !repository.demo;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow={
          <>
            <KeyChip>{repository.projectKey}</KeyChip>
            <Badge tone={repository.demo ? "warning" : "success"}>
              {repository.demo ? "DEMO REPOSITORY" : "LIVE"}
            </Badge>
            <span className="mono">{repository.defaultBranch}</span>
          </>
        }
        title={repository.fullName}
        description={`Connected to ${repository.projectName}. Pull requests are linked to tasks when a task key appears in the title or branch.`}
        actions={
          <>
            <Link to={`/w/${workspace.slug}/github`} className="btn btn--ghost">
              <ArrowLeft size={15} />
              <span>GitHub</span>
            </Link>
            {repository.htmlUrl ? (
              <a
                href={repository.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn--secondary"
              >
                <ExternalLink size={14} />
                <span>Open on GitHub</span>
              </a>
            ) : null}
            {live && canManage ? (
              <Button
                variant="secondary"
                icon={<RefreshCw size={14} />}
                loading={syncMutation.isPending}
                onClick={() => syncMutation.mutate()}
              >
                Sync pull requests
              </Button>
            ) : null}
          </>
        }
      />

      <div className="repo-hero">
        <div className="repo-hero__identity">
          <span className="repo-hero__mark">
            <GitHubMark size={22} />
          </span>
          <div>
            <span className="eyebrow">Repository</span>
            <h2>{repository.fullName}</h2>
            <p>
              {repository.privateRepo ? "Private" : "Public"} · default branch{" "}
              <span className="mono">{repository.defaultBranch}</span> · connected by{" "}
              {repository.connectedByName ?? "a workspace manager"}
            </p>
          </div>
        </div>
        <div className="repo-hero__stats">
          <div>
            <span className="mono">{detail.pullRequests.length}</span>
            <small>pull requests</small>
          </div>
          <div>
            <span className="mono">
              {detail.pullRequests.filter((pullRequest) => pullRequest.state === "OPEN").length}
            </span>
            <small>open</small>
          </div>
          <div>
            <span className="mono">{detail.recentEvents.length}</span>
            <small>recent events</small>
          </div>
        </div>
        <div className="repo-hero__actions">
          <Badge tone={repository.webhookConfigured ? "success" : "neutral"}>
            <Webhook size={11} />
            {repository.webhookConfigured ? "Webhook configured" : "Webhook not configured"}
          </Badge>
          {canManage ? (
            <>
              {live ? (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Webhook size={13} />}
                  loading={webhookMutation.isPending}
                  onClick={() => webhookMutation.mutate()}
                >
                  {repository.webhookConfigured ? "Re-register webhook" : "Configure webhook"}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="danger"
                icon={<Trash2 size={13} />}
                onClick={() => setDisconnectOpen(true)}
              >
                Disconnect
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {repository.demo ? (
        <div className="inline-message inline-message--warning">
          <FlaskConical size={14} /> This repository is demo data. Simulated merges are
          processed by the real webhook pipeline but marked as simulated and never sent to
          GitHub.
        </div>
      ) : null}

      <Card>
        <CardHeader
          eyebrow="Review trail"
          title={`Pull requests · ${detail.pullRequests.length}`}
          description="Pull requests are ordered by GitHub activity. Linked tasks are matched by project key."
        />
        {detail.pullRequests.length === 0 ? (
          <EmptyState
            icon={<GitPullRequest size={18} />}
            title="No pull requests"
            description={
              live
                ? "Sync the repository or open a pull request on GitHub."
                : "Demo pull requests are seeded when the repository is connected."
            }
            compact
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table--wide">
              <thead>
                <tr>
                  <th>Pull request</th>
                  <th>State</th>
                  <th>Task</th>
                  <th>Author</th>
                  <th>Branch</th>
                  <th>Changes</th>
                  <th>Updated</th>
                  {repository.demo && canManage ? <th>Demo</th> : null}
                </tr>
              </thead>
              <tbody>
                {detail.pullRequests.map((pullRequest) => (
                  <tr key={pullRequest.id}>
                    <td>
                      <div className="table-primary">
                        <span className={classNames("pr-state", `pr-state--${pullRequest.state.toLowerCase()}`)}>
                          <GitPullRequest size={12} />
                        </span>
                        <div>
                          {pullRequest.htmlUrl ? (
                            <a
                              href={pullRequest.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="table-link"
                            >
                              #{pullRequest.number} {pullRequest.title}
                            </a>
                          ) : (
                            <span>
                              #{pullRequest.number} {pullRequest.title}
                            </span>
                          )}
                          <small>
                            opened {relativeTime(pullRequest.openedAt)}
                            {pullRequest.mergedAt ? ` · merged ${relativeTime(pullRequest.mergedAt)}` : ""}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge
                        tone={
                          pullRequest.state === "MERGED"
                            ? "success"
                            : pullRequest.state === "CLOSED"
                              ? "neutral"
                              : "info"
                        }
                      >
                        {pullRequest.state.toLowerCase()}
                      </Badge>
                    </td>
                    <td>
                      {pullRequest.taskId && pullRequest.taskKey ? (
                        <Link
                          to={`/w/${workspace.slug}/projects/${repository.projectId}/tasks/${pullRequest.taskId}`}
                          className="mono table-link"
                        >
                          {pullRequest.taskKey}
                        </Link>
                      ) : (
                        <span className="muted-text">—</span>
                      )}
                    </td>
                    <td>
                      <span className="mono">{pullRequest.authorLogin}</span>
                    </td>
                    <td>
                      <span className="mono table-branch">
                        <GitBranch size={11} /> {pullRequest.headBranch}
                      </span>
                    </td>
                    <td>
                      <span className="mono muted-text">
                        {pullRequest.changedFiles ?? 0}f · +{pullRequest.additions ?? 0} −
                        {pullRequest.deletions ?? 0}
                      </span>
                    </td>
                    <td>
                      <span className="muted-text">{relativeTime(pullRequest.updatedAt)}</span>
                    </td>
                    {repository.demo && canManage ? (
                      <td>
                        {pullRequest.state === "OPEN" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<GitMerge size={12} />}
                            loading={simulatingId === pullRequest.number}
                            onClick={() => {
                              setSimulatingId(pullRequest.number);
                              simulateMutation.mutate(pullRequest.number);
                            }}
                          >
                            Merge
                          </Button>
                        ) : (
                          <span className="muted-text">—</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          eyebrow="Audit trail"
          title="Webhook events"
          description="Every received delivery is recorded before processing, so a failure cannot silently disappear."
        />
        {detail.recentEvents.length === 0 ? (
          <EmptyState
            icon={<Webhook size={18} />}
            title="No webhook events"
            description={
              live
                ? "Events appear here when GitHub delivers pull request webhooks."
                : "Simulate a merge above to see the full processing path."
            }
            compact
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Delivery</th>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Received</th>
                  <th>Processed</th>
                </tr>
              </thead>
              <tbody>
                {detail.recentEvents.map((event) => (
                  <tr key={event.id}>
                    <td>
                      <span className="mono table-delivery">{event.deliveryId}</span>
                    </td>
                    <td>
                      <span className="mono">
                        {event.eventType}
                        {event.action ? `.${event.action}` : ""}
                      </span>
                    </td>
                    <td>
                      <Badge tone={WEBHOOK_TONE[event.status]} dot>
                        {event.status.toLowerCase()}
                      </Badge>
                    </td>
                    <td>
                      {event.simulated ? (
                        <Badge tone="warning">
                          <FlaskConical size={10} /> Simulated
                        </Badge>
                      ) : (
                        <Badge tone="neutral">GitHub</Badge>
                      )}
                    </td>
                    <td className="muted-text">{formatDateTime(event.createdAt)}</td>
                    <td className="muted-text">
                      {event.processedAt ? (
                        <span className="table-processed">
                          <CheckCircle2 size={12} /> {relativeTime(event.processedAt)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {detail.recentEvents.some((event) => event.errorMessage) ? (
          <div className="inline-message inline-message--danger">
            One or more deliveries failed. Check the backend log using the recorded delivery ID.
          </div>
        ) : null}
      </Card>

      <ConfirmDialog
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        onConfirm={() => disconnectMutation.mutate()}
        title={`Disconnect ${repository.fullName}?`}
        description="Pull request history stays in the database for audit purposes, but the repository is no longer active in this workspace and webhooks should be removed on GitHub."
        confirmLabel="Disconnect repository"
        loading={disconnectMutation.isPending}
      />
    </div>
  );
}
