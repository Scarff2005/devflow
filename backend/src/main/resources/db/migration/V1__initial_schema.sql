-- ============================================================================
-- DevFlow initial schema
-- SQL Server 2025 / Flyway V1
--
-- Conventions:
--   * All identifiers are explicit and match the JPA @Column mappings.
--   * Instant values are DATETIMEOFFSET(6) (UTC) so audit data is unambiguous.
--   * Business keys are enforced with unique constraints, not application checks.
--   * Log tables keep history; task deletion is guarded in the service layer.
-- ============================================================================

CREATE TABLE users (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    email           NVARCHAR(255) NOT NULL,
    password_hash   NVARCHAR(100) NOT NULL,
    display_name    NVARCHAR(120) NOT NULL,
    job_title       NVARCHAR(120) NULL,
    status          NVARCHAR(20) NOT NULL CONSTRAINT df_users_status DEFAULT 'ACTIVE',
    last_login_at   DATETIMEOFFSET(6) NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_users_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_users_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'DISABLED'))
);

CREATE TABLE workspaces (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    name            NVARCHAR(120) NOT NULL,
    slug            NVARCHAR(80) NOT NULL,
    description     NVARCHAR(2000) NULL,
    owner_id        BIGINT NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_workspaces_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_workspaces_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_workspaces PRIMARY KEY (id),
    CONSTRAINT uq_workspaces_slug UNIQUE (slug),
    CONSTRAINT fk_workspaces_owner FOREIGN KEY (owner_id) REFERENCES users (id)
);

CREATE TABLE workspace_members (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    workspace_id    BIGINT NOT NULL,
    user_id         BIGINT NOT NULL,
    role            NVARCHAR(30) NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_workspace_members_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_workspace_members_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_workspace_members PRIMARY KEY (id),
    CONSTRAINT uq_workspace_members UNIQUE (workspace_id, user_id),
    CONSTRAINT ck_workspace_members_role CHECK (role IN ('WORKSPACE_OWNER', 'PROJECT_MANAGER', 'DEVELOPER')),
    CONSTRAINT fk_workspace_members_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_workspace_members_user FOREIGN KEY (user_id) REFERENCES users (id)
);
CREATE INDEX ix_workspace_members_user ON workspace_members (user_id);

CREATE TABLE workspace_invitations (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    workspace_id    BIGINT NOT NULL,
    email           NVARCHAR(255) NOT NULL,
    role            NVARCHAR(30) NOT NULL,
    token           NVARCHAR(80) NOT NULL,
    invited_by_id   BIGINT NOT NULL,
    expires_at      DATETIMEOFFSET(6) NOT NULL,
    accepted_at     DATETIMEOFFSET(6) NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_workspace_invitations_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_workspace_invitations_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_workspace_invitations PRIMARY KEY (id),
    CONSTRAINT uq_workspace_invitations_token UNIQUE (token),
    CONSTRAINT ck_workspace_invitations_role CHECK (role IN ('WORKSPACE_OWNER', 'PROJECT_MANAGER', 'DEVELOPER')),
    CONSTRAINT fk_workspace_invitations_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_workspace_invitations_inviter FOREIGN KEY (invited_by_id) REFERENCES users (id)
);
CREATE INDEX ix_workspace_invitations_workspace ON workspace_invitations (workspace_id, accepted_at);
CREATE INDEX ix_workspace_invitations_email ON workspace_invitations (email, accepted_at);

CREATE TABLE sprints (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    project_id      BIGINT NOT NULL,
    name            NVARCHAR(120) NOT NULL,
    goal            NVARCHAR(1000) NULL,
    status          NVARCHAR(20) NOT NULL CONSTRAINT df_sprints_status DEFAULT 'PLANNED',
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    started_at      DATETIMEOFFSET(6) NULL,
    completed_at    DATETIMEOFFSET(6) NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_sprints_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_sprints_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_sprints PRIMARY KEY (id),
    CONSTRAINT uq_sprints_project_name UNIQUE (project_id, name),
    CONSTRAINT ck_sprints_status CHECK (status IN ('PLANNED', 'ACTIVE', 'COMPLETED')),
    CONSTRAINT ck_sprints_dates CHECK (end_date >= start_date)
);

CREATE TABLE projects (
    id                BIGINT IDENTITY(1,1) NOT NULL,
    workspace_id      BIGINT NOT NULL,
    project_key       NVARCHAR(10) NOT NULL,
    name              NVARCHAR(160) NOT NULL,
    description       NVARCHAR(4000) NULL,
    status            NVARCHAR(20) NOT NULL CONSTRAINT df_projects_status DEFAULT 'ACTIVE',
    owner_id          BIGINT NOT NULL,
    start_date        DATE NULL,
    due_date          DATE NULL,
    next_task_number  INT NOT NULL CONSTRAINT df_projects_next_task_number DEFAULT 1,
    created_at        DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_projects_created_at DEFAULT SYSUTCDATETIME(),
    updated_at        DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_projects_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_projects PRIMARY KEY (id),
    CONSTRAINT uq_projects_workspace_key UNIQUE (workspace_id, project_key),
    CONSTRAINT ck_projects_status CHECK (status IN ('ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED')),
    CONSTRAINT ck_projects_dates CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date),
    CONSTRAINT fk_projects_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id),
    CONSTRAINT fk_projects_owner FOREIGN KEY (owner_id) REFERENCES users (id)
);
CREATE INDEX ix_projects_workspace_status ON projects (workspace_id, status);

CREATE TABLE project_members (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    project_id      BIGINT NOT NULL,
    user_id         BIGINT NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_project_members_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_project_members_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_project_members PRIMARY KEY (id),
    CONSTRAINT uq_project_members UNIQUE (project_id, user_id),
    CONSTRAINT fk_project_members_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
    CONSTRAINT fk_project_members_user FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE tasks (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    project_id      BIGINT NOT NULL,
    task_number     INT NOT NULL,
    task_key        NVARCHAR(24) NOT NULL,
    title           NVARCHAR(240) NOT NULL,
    description     NVARCHAR(MAX) NULL,
    status          NVARCHAR(20) NOT NULL CONSTRAINT df_tasks_status DEFAULT 'BACKLOG',
    priority        NVARCHAR(20) NOT NULL CONSTRAINT df_tasks_priority DEFAULT 'MEDIUM',
    assignee_id     BIGINT NULL,
    reporter_id     BIGINT NOT NULL,
    sprint_id       BIGINT NULL,
    due_date        DATE NULL,
    completed_at    DATETIMEOFFSET(6) NULL,
    is_archived     BIT NOT NULL CONSTRAINT df_tasks_is_archived DEFAULT 0,
    version         BIGINT NOT NULL CONSTRAINT df_tasks_version DEFAULT 0,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_tasks_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_tasks_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_tasks PRIMARY KEY (id),
    CONSTRAINT uq_tasks_project_key UNIQUE (project_id, task_key),
    CONSTRAINT uq_tasks_project_number UNIQUE (project_id, task_number),
    CONSTRAINT ck_tasks_status CHECK (status IN ('BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED')),
    CONSTRAINT ck_tasks_priority CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES users (id),
    CONSTRAINT fk_tasks_reporter FOREIGN KEY (reporter_id) REFERENCES users (id),
    CONSTRAINT fk_tasks_sprint FOREIGN KEY (sprint_id) REFERENCES sprints (id) ON DELETE SET NULL
);
CREATE INDEX ix_tasks_project_status ON tasks (project_id, status, is_archived);
CREATE INDEX ix_tasks_project_assignee ON tasks (project_id, assignee_id, status);
CREATE INDEX ix_tasks_project_due ON tasks (project_id, due_date);
CREATE INDEX ix_tasks_sprint ON tasks (sprint_id);

CREATE TABLE task_comments (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    task_id         BIGINT NOT NULL,
    author_id       BIGINT NOT NULL,
    body            NVARCHAR(MAX) NOT NULL,
    is_edited       BIT NOT NULL CONSTRAINT df_task_comments_is_edited DEFAULT 0,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_task_comments_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_task_comments_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_task_comments PRIMARY KEY (id),
    CONSTRAINT fk_task_comments_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    CONSTRAINT fk_task_comments_author FOREIGN KEY (author_id) REFERENCES users (id)
);
CREATE INDEX ix_task_comments_task_created ON task_comments (task_id, created_at);

CREATE TABLE labels (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    project_id      BIGINT NOT NULL,
    name            NVARCHAR(60) NOT NULL,
    color           NVARCHAR(7) NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_labels_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_labels_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_labels PRIMARY KEY (id),
    CONSTRAINT uq_labels_project_name UNIQUE (project_id, name),
    CONSTRAINT fk_labels_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

CREATE TABLE task_labels (
    task_id         BIGINT NOT NULL,
    label_id        BIGINT NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_task_labels_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_task_labels PRIMARY KEY (task_id, label_id),
    CONSTRAINT fk_task_labels_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    CONSTRAINT fk_task_labels_label FOREIGN KEY (label_id) REFERENCES labels (id) ON DELETE CASCADE
);
CREATE INDEX ix_task_labels_label ON task_labels (label_id);

CREATE TABLE sprint_tasks (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    sprint_id       BIGINT NOT NULL,
    task_id         BIGINT NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_sprint_tasks_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_sprint_tasks_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_sprint_tasks PRIMARY KEY (id),
    CONSTRAINT uq_sprint_tasks UNIQUE (sprint_id, task_id),
    CONSTRAINT fk_sprint_tasks_sprint FOREIGN KEY (sprint_id) REFERENCES sprints (id) ON DELETE CASCADE,
    CONSTRAINT fk_sprint_tasks_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE
);
CREATE INDEX ix_sprint_tasks_task ON sprint_tasks (task_id);

-- SQL Server filtered unique index: one active sprint per project, enforced by the database.
CREATE UNIQUE INDEX uq_sprints_one_active_per_project
    ON sprints (project_id)
    WHERE status = 'ACTIVE';

CREATE TABLE github_repositories (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    workspace_id        BIGINT NOT NULL,
    project_id          BIGINT NOT NULL,
    owner_login         NVARCHAR(120) NOT NULL,
    repo_name           NVARCHAR(120) NOT NULL,
    full_name           NVARCHAR(241) NOT NULL,
    html_url            NVARCHAR(500) NOT NULL,
    default_branch      NVARCHAR(120) NOT NULL,
    is_private_repo     BIT NOT NULL CONSTRAINT df_github_repositories_private DEFAULT 0,
    webhook_configured  BIT NOT NULL CONSTRAINT df_github_repositories_webhook DEFAULT 0,
    is_demo             BIT NOT NULL CONSTRAINT df_github_repositories_demo DEFAULT 0,
    webhook_id          BIGINT NULL,
    connected_by_id     BIGINT NOT NULL,
    is_active           BIT NOT NULL CONSTRAINT df_github_repositories_active DEFAULT 1,
    created_at          DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_github_repositories_created_at DEFAULT SYSUTCDATETIME(),
    updated_at          DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_github_repositories_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_github_repositories PRIMARY KEY (id),
    CONSTRAINT uq_github_repositories_full_name UNIQUE (full_name),
    CONSTRAINT fk_github_repositories_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id),
    CONSTRAINT fk_github_repositories_project FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT fk_github_repositories_user FOREIGN KEY (connected_by_id) REFERENCES users (id)
);
CREATE INDEX ix_github_repositories_project ON github_repositories (project_id, is_active);

CREATE TABLE pull_requests (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    repository_id   BIGINT NOT NULL,
    task_id         BIGINT NULL,
    pr_number       INT NOT NULL,
    title           NVARCHAR(300) NOT NULL,
    state           NVARCHAR(20) NOT NULL,
    author_login    NVARCHAR(120) NULL,
    head_branch     NVARCHAR(240) NULL,
    base_branch     NVARCHAR(240) NULL,
    html_url        NVARCHAR(500) NULL,
    is_draft        BIT NOT NULL CONSTRAINT df_pull_requests_draft DEFAULT 0,
    merged_at       DATETIMEOFFSET(6) NULL,
    opened_at       DATETIMEOFFSET(6) NULL,
    changed_files   INT NULL,
    additions       INT NULL,
    deletions       INT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_pull_requests_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_pull_requests_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_pull_requests PRIMARY KEY (id),
    CONSTRAINT uq_pull_requests_repo_number UNIQUE (repository_id, pr_number),
    CONSTRAINT ck_pull_requests_state CHECK (state IN ('OPEN', 'CLOSED', 'MERGED')),
    CONSTRAINT fk_pull_requests_repo FOREIGN KEY (repository_id) REFERENCES github_repositories (id) ON DELETE CASCADE,
    CONSTRAINT fk_pull_requests_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE SET NULL
);
CREATE INDEX ix_pull_requests_task ON pull_requests (task_id);
CREATE INDEX ix_pull_requests_repo_state ON pull_requests (repository_id, state);

CREATE TABLE task_branches (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    task_id         BIGINT NOT NULL,
    repository_id   BIGINT NOT NULL,
    branch_name     NVARCHAR(240) NOT NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_task_branches_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_task_branches_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_task_branches PRIMARY KEY (id),
    CONSTRAINT uq_task_branches_name UNIQUE (task_id, branch_name),
    CONSTRAINT fk_task_branches_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    CONSTRAINT fk_task_branches_repo FOREIGN KEY (repository_id) REFERENCES github_repositories (id) ON DELETE CASCADE
);
CREATE INDEX ix_task_branches_repo ON task_branches (repository_id);

CREATE TABLE webhook_events (
    id                      BIGINT IDENTITY(1,1) NOT NULL,
    delivery_id             NVARCHAR(80) NOT NULL,
    event_type              NVARCHAR(60) NOT NULL,
    action                  NVARCHAR(60) NULL,
    repository_full_name    NVARCHAR(241) NULL,
    payload                 NVARCHAR(MAX) NOT NULL,
    status                  NVARCHAR(20) NOT NULL,
    error_message           NVARCHAR(2000) NULL,
    is_simulated            BIT NOT NULL CONSTRAINT df_webhook_events_simulated DEFAULT 0,
    processed_at            DATETIMEOFFSET(6) NULL,
    created_at              DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_webhook_events_created_at DEFAULT SYSUTCDATETIME(),
    updated_at              DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_webhook_events_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_webhook_events PRIMARY KEY (id),
    CONSTRAINT uq_webhook_events_delivery UNIQUE (delivery_id),
    CONSTRAINT ck_webhook_events_status CHECK (status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED'))
);
CREATE INDEX ix_webhook_events_status ON webhook_events (status, created_at);
CREATE INDEX ix_webhook_events_received ON webhook_events (created_at DESC);

CREATE TABLE notifications (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    user_id         BIGINT NOT NULL,
    workspace_id    BIGINT NULL,
    type            NVARCHAR(40) NOT NULL,
    title           NVARCHAR(200) NOT NULL,
    body            NVARCHAR(1000) NULL,
    link            NVARCHAR(300) NULL,
    read_at         DATETIMEOFFSET(6) NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_notifications_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_notifications_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT ck_notifications_type CHECK (type IN ('TASK_ASSIGNED', 'TASK_STATUS_CHANGED', 'COMMENT_ADDED', 'PULL_REQUEST_MERGED', 'SPRINT_STARTED', 'SPRINT_COMPLETED', 'INVITATION', 'SYSTEM')),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_notifications_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id)
);
CREATE INDEX ix_notifications_user_read ON notifications (user_id, read_at);
CREATE INDEX ix_notifications_user_created ON notifications (user_id, created_at DESC);

CREATE TABLE activity_logs (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    workspace_id    BIGINT NOT NULL,
    project_id      BIGINT NULL,
    task_id         BIGINT NULL,
    actor_id        BIGINT NULL,
    action          NVARCHAR(60) NOT NULL,
    entity_type     NVARCHAR(40) NOT NULL,
    entity_id       BIGINT NULL,
    summary         NVARCHAR(500) NOT NULL,
    metadata        NVARCHAR(MAX) NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_activity_logs_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_activity_logs_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_activity_logs PRIMARY KEY (id),
    CONSTRAINT fk_activity_logs_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
    CONSTRAINT fk_activity_logs_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE SET NULL,
    CONSTRAINT fk_activity_logs_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE SET NULL,
    CONSTRAINT fk_activity_logs_actor FOREIGN KEY (actor_id) REFERENCES users (id)
);
CREATE INDEX ix_activity_logs_project_created ON activity_logs (project_id, created_at DESC);
CREATE INDEX ix_activity_logs_workspace_created ON activity_logs (workspace_id, created_at DESC);
CREATE INDEX ix_activity_logs_task_created ON activity_logs (task_id, created_at DESC);

CREATE TABLE audit_logs (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    workspace_id    BIGINT NULL,
    actor_id        BIGINT NULL,
    event_type      NVARCHAR(60) NOT NULL,
    details         NVARCHAR(2000) NULL,
    ip_address      NVARCHAR(60) NULL,
    user_agent      NVARCHAR(300) NULL,
    created_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_audit_logs_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIMEOFFSET(6) NOT NULL CONSTRAINT df_audit_logs_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_audit_logs PRIMARY KEY (id),
    CONSTRAINT fk_audit_logs_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE SET NULL,
    CONSTRAINT fk_audit_logs_actor FOREIGN KEY (actor_id) REFERENCES users (id)
);
CREATE INDEX ix_audit_logs_workspace_created ON audit_logs (workspace_id, created_at DESC);
