import type {
  ActivityItem,
  ApiErrorBody,
  AvailableRepository,
  Comment,
  CurrentUserResponse,
  Dashboard,
  GithubRepository,
  GithubStatus,
  Invitation,
  InvitationPreview,
  Label,
  Member,
  MessageResponse,
  Notification,
  PageResponse,
  ProjectAnalytics,
  ProjectDetail,
  ProjectStatus,
  ProjectSummary,
  PullRequest,
  RepositoryDetail,
  Sprint,
  SprintDetail,
  SprintStatus,
  Task,
  TaskDetail,
  TaskPriority,
  TaskStatus,
  TaskSummary,
  UserProfile,
  Workspace,
  WorkspaceRole,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/+$/, "");

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: { field: string; message: string }[];
  readonly requestId?: string;

  constructor(status: number, body?: Partial<ApiErrorBody>) {
    super(body?.message || "Something went wrong. Please try again.");
    this.name = "ApiRequestError";
    this.status = status;
    this.code = body?.code || "UNKNOWN";
    this.fieldErrors = body?.fieldErrors ?? [];
    this.requestId = body?.requestId ?? undefined;
  }

  fieldError(field: string): string | undefined {
    return this.fieldErrors.find((error) => error.field === field)?.message;
  }
}

export function isApiError(error: unknown, status?: number): error is ApiRequestError {
  return error instanceof ApiRequestError && (status === undefined || error.status === status);
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const entry = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return entry.slice(prefix.length);
  }
}

let csrfPromise: Promise<void> | null = null;

/** Fetch a CSRF token before the first state-changing request. */
export function ensureCsrf(force = false): Promise<void> {
  if (!force && readCookie("XSRF-TOKEN")) return Promise.resolve();
  if (!csrfPromise) {
    csrfPromise = fetch(`${API_BASE}/auth/csrf`, {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then((response) => {
        if (!response.ok) {
          throw new ApiRequestError(response.status);
        }
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  retryCsrf?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(method);
  if (mutating) {
    await ensureCsrf();
  }

  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (mutating) {
    const token = readCookie("XSRF-TOKEN");
    if (token) headers.set("X-XSRF-TOKEN", token);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiRequestError(0, {
      message: "Cannot reach the DevFlow API. Check that the backend is running.",
      code: "NETWORK_ERROR",
    });
  }

  if (response.status === 403 && mutating && options.retryCsrf !== false) {
    await ensureCsrf(true);
    return request<T>(path, { ...options, retryCsrf: false });
  }

  if (!response.ok) {
    let body: Partial<ApiErrorBody> | undefined;
    try {
      body = (await response.json()) as Partial<ApiErrorBody>;
    } catch {
      body = undefined;
    }
    throw new ApiRequestError(response.status, body);
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

type QueryValue = string | number | boolean | undefined | null;

function query(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const serialised = search.toString();
  return serialised ? `?${serialised}` : "";
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export const authApi = {
  me: () => request<CurrentUserResponse>("/auth/me"),
  login: (email: string, password: string) =>
    request<CurrentUserResponse>("/auth/login", {
      method: "POST",
      body: { email, password },
    }),
  register: (input: {
    email: string;
    displayName: string;
    password: string;
    confirmPassword: string;
    invitationToken?: string;
  }) => request<CurrentUserResponse>("/auth/register", { method: "POST", body: input }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  updateProfile: (input: { displayName: string; jobTitle?: string }) =>
    request<UserProfile>("/auth/profile", { method: "PATCH", body: input }),
  changePassword: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => request<MessageResponse>("/auth/password", { method: "POST", body: input }),
};

/* ------------------------------------------------------------------ */
/* Workspaces                                                          */
/* ------------------------------------------------------------------ */

export const workspaceApi = {
  list: () => request<Workspace[]>("/workspaces"),
  get: (workspaceId: number) => request<Workspace>(`/workspaces/${workspaceId}`),
  create: (input: { name: string; description?: string }) =>
    request<Workspace>("/workspaces", { method: "POST", body: input }),
  update: (workspaceId: number, input: { name: string; description?: string }) =>
    request<Workspace>(`/workspaces/${workspaceId}`, { method: "PATCH", body: input }),
  members: (workspaceId: number) => request<Member[]>(`/workspaces/${workspaceId}/members`),
  changeRole: (workspaceId: number, userId: number, role: WorkspaceRole) =>
    request<Member>(`/workspaces/${workspaceId}/members/${userId}`, {
      method: "PATCH",
      body: { role },
    }),
  removeMember: (workspaceId: number, userId: number) =>
    request<void>(`/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }),
  invitations: (workspaceId: number) =>
    request<Invitation[]>(`/workspaces/${workspaceId}/invitations`),
  invite: (workspaceId: number, input: { email: string; role: WorkspaceRole }) =>
    request<Invitation>(`/workspaces/${workspaceId}/invitations`, {
      method: "POST",
      body: input,
    }),
  revokeInvitation: (workspaceId: number, invitationId: number) =>
    request<void>(`/workspaces/${workspaceId}/invitations/${invitationId}`, {
      method: "DELETE",
    }),
  auditLogs: (workspaceId: number, page = 0, size = 20) =>
    request<PageResponse<import("../types/api").AuditLog>>(
      `/workspaces/${workspaceId}/audit-logs${query({ page, size })}`,
    ),
};

/* ------------------------------------------------------------------ */
/* Projects                                                           */
/* ------------------------------------------------------------------ */

export interface ProjectListParams {
  status?: ProjectStatus;
  q?: string;
  page?: number;
  size?: number;
}

export const projectApi = {
  list: (workspaceId: number, params: ProjectListParams = {}) =>
    request<PageResponse<ProjectSummary>>(
      `/workspaces/${workspaceId}/projects${query({
        status: params.status,
        q: params.q,
        page: params.page ?? 0,
        size: params.size ?? 50,
      })}`,
    ),
  get: (workspaceId: number, projectId: number) =>
    request<ProjectDetail>(`/workspaces/${workspaceId}/projects/${projectId}`),
  create: (
    workspaceId: number,
    input: {
      name: string;
      key: string;
      description?: string;
      ownerId: number;
      startDate?: string | null;
      dueDate?: string | null;
    },
  ) =>
    request<ProjectDetail>(`/workspaces/${workspaceId}/projects`, {
      method: "POST",
      body: input,
    }),
  update: (
    workspaceId: number,
    projectId: number,
    input: {
      name: string;
      description?: string;
      status: ProjectStatus;
      ownerId: number;
      startDate?: string | null;
      dueDate?: string | null;
    },
  ) =>
    request<ProjectDetail>(`/workspaces/${workspaceId}/projects/${projectId}`, {
      method: "PUT",
      body: input,
    }),
  addMember: (workspaceId: number, projectId: number, userId: number) =>
    request<import("../types/api").ProjectMember>(
      `/workspaces/${workspaceId}/projects/${projectId}/members`,
      { method: "POST", body: { userId } },
    ),
  removeMember: (workspaceId: number, projectId: number, userId: number) =>
    request<void>(`/workspaces/${workspaceId}/projects/${projectId}/members/${userId}`, {
      method: "DELETE",
    }),
  createLabel: (workspaceId: number, projectId: number, input: { name: string; color: string }) =>
    request<Label>(`/workspaces/${workspaceId}/projects/${projectId}/labels`, {
      method: "POST",
      body: input,
    }),
  updateLabel: (
    workspaceId: number,
    projectId: number,
    labelId: number,
    input: { name: string; color: string },
  ) =>
    request<Label>(`/workspaces/${workspaceId}/projects/${projectId}/labels/${labelId}`, {
      method: "PUT",
      body: input,
    }),
  deleteLabel: (workspaceId: number, projectId: number, labelId: number) =>
    request<void>(`/workspaces/${workspaceId}/projects/${projectId}/labels/${labelId}`, {
      method: "DELETE",
    }),
  activity: (workspaceId: number, projectId: number, page = 0, size = 20) =>
    request<PageResponse<ActivityItem>>(
      `/workspaces/${workspaceId}/projects/${projectId}/activity${query({ page, size })}`,
    ),
};

/* ------------------------------------------------------------------ */
/* Tasks                                                              */
/* ------------------------------------------------------------------ */

export interface TaskSearchParams {
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: number;
  unassigned?: boolean;
  labelId?: number;
  sprintId?: number;
  q?: string;
  archived?: boolean;
  overdue?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

export interface TaskWriteInput {
  title: string;
  description?: string;
  priority: TaskPriority;
  assigneeId?: number | null;
  sprintId?: number | null;
  dueDate?: string | null;
  labelIds?: number[];
}

export const taskApi = {
  search: (workspaceId: number, projectId: number, params: TaskSearchParams = {}) =>
    request<PageResponse<TaskSummary>>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks${query({
        status: params.status,
        priority: params.priority,
        assigneeId: params.assigneeId,
        unassigned: params.unassigned,
        labelId: params.labelId,
        sprintId: params.sprintId,
        q: params.q,
        archived: params.archived,
        overdue: params.overdue,
        page: params.page ?? 0,
        size: params.size ?? 20,
        sort: params.sort,
      })}`,
    ),
  board: (workspaceId: number, projectId: number) =>
    request<TaskSummary[]>(`/workspaces/${workspaceId}/projects/${projectId}/board`),
  get: (workspaceId: number, projectId: number, taskId: number) =>
    request<TaskDetail>(`/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}`),
  create: (workspaceId: number, projectId: number, input: TaskWriteInput) =>
    request<Task>(`/workspaces/${workspaceId}/projects/${projectId}/tasks`, {
      method: "POST",
      body: input,
    }),
  update: (
    workspaceId: number,
    projectId: number,
    taskId: number,
    input: TaskWriteInput & { version: number },
  ) =>
    request<Task>(`/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}`, {
      method: "PUT",
      body: input,
    }),
  changeStatus: (
    workspaceId: number,
    projectId: number,
    taskId: number,
    status: TaskStatus,
    version: number,
  ) =>
    request<Task>(`/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/status`, {
      method: "PATCH",
      body: { status, version },
    }),
  archive: (workspaceId: number, projectId: number, taskId: number, archived: boolean) =>
    request<void>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/${archived ? "archive" : "restore"}`,
      { method: "POST" },
    ),
  delete: (workspaceId: number, projectId: number, taskId: number) =>
    request<void>(`/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}`, {
      method: "DELETE",
    }),
  comments: (workspaceId: number, projectId: number, taskId: number) =>
    request<Comment[]>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/comments`,
    ),
  addComment: (workspaceId: number, projectId: number, taskId: number, body: string) =>
    request<Comment>(`/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/comments`, {
      method: "POST",
      body: { body },
    }),
  deleteComment: (
    workspaceId: number,
    projectId: number,
    taskId: number,
    commentId: number,
  ) =>
    request<void>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/comments/${commentId}`,
      { method: "DELETE" },
    ),
  activity: (workspaceId: number, projectId: number, taskId: number, page = 0, size = 30) =>
    request<PageResponse<ActivityItem>>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/activity${query({
        page,
        size,
      })}`,
    ),
};

/* ------------------------------------------------------------------ */
/* Sprints                                                            */
/* ------------------------------------------------------------------ */

export interface SprintInput {
  name: string;
  goal?: string;
  startDate: string;
  endDate: string;
}

export const sprintApi = {
  list: (workspaceId: number, projectId: number) =>
    request<Sprint[]>(`/workspaces/${workspaceId}/projects/${projectId}/sprints`),
  active: (workspaceId: number, projectId: number) =>
    request<SprintDetail>(`/workspaces/${workspaceId}/projects/${projectId}/sprints/active`),
  get: (workspaceId: number, projectId: number, sprintId: number) =>
    request<SprintDetail>(`/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}`),
  create: (workspaceId: number, projectId: number, input: SprintInput) =>
    request<Sprint>(`/workspaces/${workspaceId}/projects/${projectId}/sprints`, {
      method: "POST",
      body: input,
    }),
  update: (workspaceId: number, projectId: number, sprintId: number, input: SprintInput) =>
    request<Sprint>(`/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}`, {
      method: "PUT",
      body: input,
    }),
  start: (workspaceId: number, projectId: number, sprintId: number) =>
    request<Sprint>(
      `/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}/start`,
      { method: "POST" },
    ),
  complete: (
    workspaceId: number,
    projectId: number,
    sprintId: number,
    moveIncompleteToSprintId?: number | null,
  ) =>
    request<Sprint>(
      `/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}/complete`,
      { method: "POST", body: { moveIncompleteToSprintId: moveIncompleteToSprintId ?? null } },
    ),
  addTask: (workspaceId: number, projectId: number, sprintId: number, taskId: number) =>
    request<TaskSummary>(
      `/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}/tasks`,
      { method: "POST", body: { taskId } },
    ),
  removeTask: (workspaceId: number, projectId: number, sprintId: number, taskId: number) =>
    request<void>(
      `/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}/tasks/${taskId}`,
      { method: "DELETE" },
    ),
  status: (sprintId: number) => sprintId as unknown as SprintStatus,
};

/* ------------------------------------------------------------------ */
/* Analytics                                                          */
/* ------------------------------------------------------------------ */

export const analyticsApi = {
  dashboard: (workspaceId: number) =>
    request<Dashboard>(`/workspaces/${workspaceId}/dashboard`),
  project: (workspaceId: number, projectId: number) =>
    request<ProjectAnalytics>(`/workspaces/${workspaceId}/projects/${projectId}/analytics`),
};

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

export const notificationApi = {
  list: (unreadOnly = false, page = 0, size = 30) =>
    request<PageResponse<Notification>>(
      `/notifications${query({ unreadOnly, page, size })}`,
    ),
  unreadCount: () => request<{ count: number }>("/notifications/unread-count"),
  markRead: (notificationId: number) =>
    request<Notification>(`/notifications/${notificationId}/read`, { method: "POST" }),
  markAllRead: () => request<MessageResponse>("/notifications/read-all", { method: "POST" }),
};

/* ------------------------------------------------------------------ */
/* GitHub                                                             */
/* ------------------------------------------------------------------ */

export const githubApi = {
  status: (workspaceId: number) =>
    request<GithubStatus>(`/workspaces/${workspaceId}/github/status`),
  availableRepositories: (workspaceId: number) =>
    request<AvailableRepository[]>(`/workspaces/${workspaceId}/github/available-repositories`),
  repositories: (workspaceId: number) =>
    request<GithubRepository[]>(`/workspaces/${workspaceId}/repositories`),
  repository: (workspaceId: number, repositoryId: number) =>
    request<RepositoryDetail>(`/workspaces/${workspaceId}/repositories/${repositoryId}`),
  connect: (workspaceId: number, projectId: number, fullName: string) =>
    request<GithubRepository>(`/workspaces/${workspaceId}/repositories`, {
      method: "POST",
      body: { projectId, fullName },
    }),
  disconnect: (workspaceId: number, repositoryId: number) =>
    request<void>(`/workspaces/${workspaceId}/repositories/${repositoryId}`, {
      method: "DELETE",
    }),
  configureWebhook: (workspaceId: number, repositoryId: number) =>
    request<GithubRepository>(
      `/workspaces/${workspaceId}/repositories/${repositoryId}/webhook`,
      { method: "POST" },
    ),
  sync: (workspaceId: number, repositoryId: number) =>
    request<MessageResponse>(`/workspaces/${workspaceId}/repositories/${repositoryId}/sync`, {
      method: "POST",
    }),
  projectPullRequests: (workspaceId: number, projectId: number) =>
    request<PullRequest[]>(
      `/workspaces/${workspaceId}/projects/${projectId}/pull-requests`,
    ),
  linkBranch: (
    workspaceId: number,
    projectId: number,
    taskId: number,
    repositoryId: number,
    branchName: string,
  ) =>
    request<import("../types/api").Branch>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/branches`,
      { method: "POST", body: { repositoryId, branchName } },
    ),
  unlinkBranch: (
    workspaceId: number,
    projectId: number,
    taskId: number,
    branchId: number,
  ) =>
    request<void>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/branches/${branchId}`,
      { method: "DELETE" },
    ),
  linkPullRequest: (
    workspaceId: number,
    projectId: number,
    taskId: number,
    repositoryId: number,
    number: number,
  ) =>
    request<PullRequest>(
      `/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/pull-requests`,
      { method: "POST", body: { repositoryId, number } },
    ),
  demoEvent: (workspaceId: number, repositoryId: number, number: number, action: string) =>
    request<{ deliveryId: string; status: string }>(
      `/workspaces/${workspaceId}/github/demo-events`,
      { method: "POST", body: { repositoryId, number, action } },
    ),
};

/* ------------------------------------------------------------------ */
/* Invitations                                                        */
/* ------------------------------------------------------------------ */

export const invitationApi = {
  preview: (token: string) =>
    request<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
  accept: (token: string) =>
    request<{ workspaceId: number; workspaceName: string; message: string }>(
      `/invitations/${encodeURIComponent(token)}/accept`,
      { method: "POST" },
    ),
};

export { API_BASE };
