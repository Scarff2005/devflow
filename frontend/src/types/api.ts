export type WorkspaceRole = "WORKSPACE_OWNER" | "PROJECT_MANAGER" | "DEVELOPER";
export type ProjectStatus = "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ARCHIVED";
export type TaskStatus = "BACKLOG" | "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE" | "BLOCKED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type SprintStatus = "PLANNED" | "ACTIVE" | "COMPLETED";
export type PullRequestState = "OPEN" | "CLOSED" | "MERGED";
export type WebhookStatus = "RECEIVED" | "PROCESSED" | "IGNORED" | "FAILED";
export type NotificationType =
  | "TASK_ASSIGNED"
  | "TASK_STATUS_CHANGED"
  | "COMMENT_ADDED"
  | "PULL_REQUEST_MERGED"
  | "SPRINT_STARTED"
  | "SPRINT_COMPLETED"
  | "INVITATION"
  | "SYSTEM";

export interface UserRef {
  id: number;
  displayName: string;
  email: string;
  jobTitle?: string | null;
}

export interface UserProfile {
  id: number;
  email: string;
  displayName: string;
  jobTitle?: string | null;
  createdAt: string;
}

export interface WorkspaceMembership {
  id: number;
  name: string;
  slug: string;
  role: WorkspaceRole;
}

export interface CurrentUserResponse {
  user: UserProfile;
  workspaces: WorkspaceMembership[];
}

export interface Workspace {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  owner: UserRef;
  currentUserRole: WorkspaceRole;
  memberCount: number;
  projectCount: number;
  createdAt: string;
}

export interface Member {
  id: number;
  user: UserRef;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface Invitation {
  id: number;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
  inviteUrl: string;
  createdAt: string;
}

export interface InvitationPreview {
  workspaceName: string;
  workspaceSlug: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
  expired: boolean;
  accepted: boolean;
}

export interface AuditLog {
  id: number;
  eventType: string;
  details?: string | null;
  actor?: UserRef | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface Label {
  id: number;
  name: string;
  color: string;
}

export interface ProjectSummary {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  status: ProjectStatus;
  owner: UserRef;
  startDate?: string | null;
  dueDate?: string | null;
  memberCount: number;
  taskCount: number;
  doneCount: number;
  updatedAt: string;
}

export interface ProjectMember {
  id: number;
  user: UserRef;
  addedAt: string;
}

export interface ProjectDetail {
  project: ProjectSummary;
  members: ProjectMember[];
  labels: Label[];
}

export interface SprintRef {
  id: number;
  name: string;
  status: SprintStatus;
}

export interface TaskSummary {
  id: number;
  key: string;
  projectId: number;
  projectKey: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee?: UserRef | null;
  sprint?: SprintRef | null;
  dueDate?: string | null;
  archived: boolean;
  version: number;
  labels: Label[];
  updatedAt: string;
}

export interface Task extends TaskSummary {
  description?: string | null;
  reporter?: UserRef | null;
  completedAt?: string | null;
  commentCount: number;
  pullRequestCount: number;
  branchCount: number;
  createdAt: string;
}

export interface Sprint {
  id: number;
  projectId: number;
  name: string;
  goal?: string | null;
  status: SprintStatus;
  startDate: string;
  endDate: string;
  startedAt?: string | null;
  completedAt?: string | null;
  totalTasks: number;
  doneTasks: number;
  blockedTasks: number;
  progress: number;
  createdAt: string;
}

export interface SprintDetail {
  sprint: Sprint;
  tasks: TaskSummary[];
}

export interface ActivityItem {
  id: number;
  action: string;
  entityType: string;
  entityId: number;
  summary: string;
  actor?: UserRef | null;
  projectId?: number | null;
  projectName?: string | null;
  taskId?: number | null;
  taskKey?: string | null;
  createdAt: string;
}

export interface Comment {
  id: number;
  author: UserRef;
  body: string;
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Branch {
  id: number;
  repositoryId: number;
  repositoryFullName: string;
  branchName: string;
  createdAt: string;
}

export interface PullRequest {
  id: number;
  repositoryId: number;
  repositoryFullName: string;
  taskId?: number | null;
  taskKey?: string | null;
  number: number;
  title: string;
  state: PullRequestState;
  authorLogin: string;
  headBranch: string;
  baseBranch: string;
  htmlUrl?: string | null;
  draft: boolean;
  mergedAt?: string | null;
  openedAt: string;
  changedFiles?: number | null;
  additions?: number | null;
  deletions?: number | null;
  updatedAt: string;
}

export interface TaskDetail {
  task: Task;
  comments: Comment[];
  branches: Branch[];
  pullRequests: PullRequest[];
  activity: ActivityItem[];
}

export interface StatusCount {
  status: TaskStatus;
  count: number;
}

export interface PriorityCount {
  priority: TaskPriority;
  count: number;
}

export interface WorkloadEntry {
  userId: number;
  displayName: string;
  openTasks: number;
}

export interface Dashboard {
  totalProjects: number;
  totalTasks: number;
  openTasks: number;
  completedTasks: number;
  blockedTasks: number;
  overdueTasks: number;
  completedLast7Days: number;
  statusDistribution: StatusCount[];
  priorityDistribution: PriorityCount[];
  workload: WorkloadEntry[];
  activeSprints: Sprint[];
  recentActivity: ActivityItem[];
  myTasks: TaskSummary[];
  recentPullRequests: PullRequest[];
}

export interface ProjectAnalytics {
  projectId: number;
  projectKey: string;
  projectName: string;
  totalTasks: number;
  openTasks: number;
  completedTasks: number;
  blockedTasks: number;
  overdueTasks: number;
  completionRate: number;
  averageCompletionHours?: number | null;
  statusDistribution: StatusCount[];
  priorityDistribution: PriorityCount[];
  workload: WorkloadEntry[];
  sprints: Sprint[];
  recentActivity: ActivityItem[];
}

export interface Notification {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface GithubStatus {
  mode: string;
  live: boolean;
  tokenConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookUrl?: string | null;
  repositoryCount: number;
}

export interface AvailableRepository {
  fullName: string;
  name: string;
  ownerLogin: string;
  htmlUrl: string;
  defaultBranch: string;
  privateRepo: boolean;
  connected: boolean;
}

export interface GithubRepository {
  id: number;
  projectId: number;
  projectKey: string;
  projectName: string;
  ownerLogin: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  defaultBranch: string;
  privateRepo: boolean;
  webhookConfigured: boolean;
  demo: boolean;
  connectedByName?: string | null;
  active: boolean;
  openPullRequests: number;
  createdAt: string;
}

export interface WebhookEvent {
  id: number;
  deliveryId: string;
  eventType: string;
  action?: string | null;
  repositoryFullName?: string | null;
  status: WebhookStatus;
  simulated: boolean;
  errorMessage?: string | null;
  processedAt?: string | null;
  createdAt: string;
}

export interface RepositoryDetail {
  repository: GithubRepository;
  pullRequests: PullRequest[];
  recentEvents: WebhookEvent[];
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface MessageResponse {
  message: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  timestamp: string;
  status: number;
  code: string;
  message: string;
  path: string;
  requestId?: string | null;
  fieldErrors: FieldError[];
}
