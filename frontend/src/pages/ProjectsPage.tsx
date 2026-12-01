import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  FolderKanban,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { PageHeader, KeyChip, Pagination, Toolbar } from "../components/ui/Page";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Field, FormAlert, Input, Select, Textarea } from "../components/ui/Form";
import { Modal } from "../components/ui/Modal";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/StateViews";
import { ProjectStatusBadge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { ProgressBar } from "../components/ui/Charts";
import { useWorkspace } from "../context/WorkspaceContext";
import { useSession } from "../context/SessionContext";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../lib/hooks";
import { projectApi } from "../lib/api";
import { ApiRequestError } from "../lib/api";
import type { ProjectStatus, ProjectSummary } from "../types/api";
import {
  formatShortDate,
  percentage,
  truncate,
} from "../lib/format";
import { PROJECT_STATUS_META } from "../lib/constants";

function suggestedKey(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 4);
  return words
    .slice(0, 4)
    .map((word) => word[0])
    .join("");
}

function CreateProjectDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { workspace, members, canManage, refreshWorkspace } = useWorkspace();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();

  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState(user?.id ? String(user.id) : "");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveKey = keyTouched ? key : suggestedKey(name);

  useEffect(() => {
    if (open && user?.id && !ownerId) setOwnerId(String(user.id));
  }, [open, user?.id, ownerId]);

  const close = () => {
    if (submitting) return;
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!canManage) return;
    if (!name.trim() || !effectiveKey.trim()) {
      setError(new Error("A project needs a name and a key."));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const detail = await projectApi.create(workspace.id, {
        name: name.trim(),
        key: effectiveKey.trim().toUpperCase(),
        description: description.trim() || undefined,
        ownerId: Number(ownerId),
        startDate: startDate || null,
        dueDate: dueDate || null,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspace", workspace.id, "projects"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", workspace.id] }),
      ]);
      refreshWorkspace();
      toast.success("Project created", `${detail.project.key} · ${detail.project.name}`);
      navigate(`/w/${workspace.slug}/projects/${detail.project.id}`);
    } catch (caught) {
      setError(caught);
      setSubmitting(false);
    }
  };

  const fieldError = (field: string) =>
    error instanceof ApiRequestError ? error.fieldError(field) : undefined;

  return (
    <Modal
      open={open}
      onClose={close}
      title="Create a project"
      description="Projects hold the board, sprints and delivery history for one stream of work."
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={submitting} disabled={!canManage}>
            Create project
          </Button>
        </>
      }
    >
      <FormAlert error={error} title="Could not create the project" />
      <div className="form">
        <Field label="Project name" htmlFor="project-name" required error={fieldError("name")}>
          <Input
            id="project-name"
            placeholder="Payments API"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </Field>
        <div className="form-row">
          <Field
            label="Project key"
            htmlFor="project-key"
            hint="2–10 upper-case letters or digits. Used in task keys."
            required
            error={fieldError("key")}
          >
            <Input
              id="project-key"
              className="mono"
              placeholder="PAY"
              value={effectiveKey}
              maxLength={10}
              onChange={(event) => {
                setKeyTouched(true);
                setKey(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
              }}
            />
          </Field>
          <Field label="Owner" htmlFor="project-owner" required>
            <Select
              id="project-owner"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
            >
              {members.map((member) => (
                <option key={member.user.id} value={member.user.id}>
                  {member.user.displayName}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="project-description" hint="Optional. The problem this project solves.">
          <Textarea
            id="project-description"
            rows={3}
            placeholder="Card processing, settlements and refunds."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <div className="form-row">
          <Field label="Start date" htmlFor="project-start">
            <Input
              id="project-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </Field>
          <Field label="Due date" htmlFor="project-due">
            <Input
              id="project-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function ProjectCard({ project, workspaceSlug }: { project: ProjectSummary; workspaceSlug: string }) {
  const progress = percentage(project.doneCount, project.taskCount);
  return (
    <Link
      to={`/w/${workspaceSlug}/projects/${project.id}`}
      className="project-card"
    >
      <div className="project-card__top">
        <KeyChip>{project.key}</KeyChip>
        <ProjectStatusBadge status={project.status} />
      </div>
      <div className="project-card__body">
        <h2>{project.name}</h2>
        <p>{project.description ? truncate(project.description, 120) : "No description yet."}</p>
      </div>
      <div className="project-card__progress">
        <div className="project-card__progress-head">
          <span>
            {project.doneCount}/{project.taskCount} tasks complete
          </span>
          <span className="mono">{progress}%</span>
        </div>
        <ProgressBar value={progress} size="sm" tone={progress === 100 ? "success" : "accent"} />
      </div>
      <div className="project-card__meta">
        <span>
          <Avatar user={project.owner} size="xs" />
          {project.owner.displayName}
        </span>
        <span>
          <Users size={13} /> {project.memberCount}
        </span>
        <span>
          <CalendarDays size={13} />
          {project.dueDate ? formatShortDate(project.dueDate) : "No due date"}
        </span>
        <span className="project-card__enter">
          Open <ArrowRight size={13} />
        </span>
      </div>
    </Link>
  );
}

export function ProjectsPage() {
  useDocumentTitle("Projects");
  const { workspace, canManage, members } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ProjectStatus | "">("");
  const [page, setPage] = useState(0);
  const [createOpen, setCreateOpen] = useState(searchParams.get("create") === "1");
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    if (searchParams.get("create") === "1") setCreateOpen(true);
  }, [searchParams]);

  const queryResult = useQuery({
    queryKey: ["projects", workspace.id, deferredQuery, status, page],
    queryFn: () =>
      projectApi.list(workspace.id, {
        q: deferredQuery || undefined,
        status: status || undefined,
        page,
        size: 12,
      }),
  });

  const closeCreate = () => {
    setCreateOpen(false);
    if (searchParams.get("create")) {
      const next = new URLSearchParams(searchParams);
      next.delete("create");
      setSearchParams(next, { replace: true });
    }
  };

  const counts = useMemo(
    () => ({
      members: members.length,
      projects: queryResult.data?.totalElements ?? 0,
    }),
    [members.length, queryResult.data?.totalElements],
  );

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Project directory"
        title="Projects"
        description={`${counts.projects} ${counts.projects === 1 ? "project" : "projects"} in ${workspace.name}, with ${counts.members} people able to collaborate.`}
        actions={
          canManage ? (
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
              New project
            </Button>
          ) : (
            <Link to={`/w/${workspace.slug}/team`} className="btn btn--secondary">
              <Users size={15} />
              <span>View team</span>
            </Link>
          )
        }
      />

      <Toolbar>
        <div className="toolbar__search">
          <Search size={15} className="toolbar__search-icon" aria-hidden="true" />
          <input
            className="input"
            placeholder="Search projects"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            aria-label="Search projects"
          />
        </div>
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as ProjectStatus | "");
            setPage(0);
          }}
          className="toolbar__select"
        >
          <option value="">All statuses</option>
          {(Object.keys(PROJECT_STATUS_META) as ProjectStatus[]).map((value) => (
            <option key={value} value={value}>
              {PROJECT_STATUS_META[value].label}
            </option>
          ))}
        </Select>
        <span className="toolbar__spacer" />
        <span className="toolbar__count">
          {queryResult.data ? `${queryResult.data.totalElements} results` : "…"}
        </span>
      </Toolbar>

      {queryResult.isPending ? (
        <div className="project-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <Card key={index} className="project-card project-card--loading">
              <Skeleton width={64} height={20} />
              <Skeleton width="70%" height={22} className="skeleton--gap" />
              <Skeleton width="95%" height={12} />
              <Skeleton width="100%" height={8} className="skeleton--gap" />
              <Skeleton width="60%" height={12} />
            </Card>
          ))}
        </div>
      ) : queryResult.isError ? (
        <ErrorState
          title="Could not load projects"
          error={queryResult.error}
          onRetry={() => void queryResult.refetch()}
        />
      ) : queryResult.data && queryResult.data.content.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban size={20} />}
            title={query || status ? "No projects match those filters" : "No projects yet"}
            description={
              query || status
                ? "Clear the search and status filter to see the full directory."
                : "Create the first project to start allocating work."
            }
            action={
              canManage ? (
                <Button variant="primary" icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                  Create a project
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <>
          <div className="project-grid">
            {queryResult.data?.content.map((project) => (
              <ProjectCard key={project.id} project={project} workspaceSlug={workspace.slug} />
            ))}
          </div>
          {queryResult.data ? (
            <Pagination
              page={queryResult.data.page}
              totalPages={queryResult.data.totalPages}
              totalElements={queryResult.data.totalElements}
              onChange={setPage}
              noun="projects"
            />
          ) : null}
        </>
      )}

      <CreateProjectDialog open={createOpen} onClose={closeCreate} />
    </div>
  );
}
