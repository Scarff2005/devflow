# Database Design

DevFlow uses SQL Server with Hibernate for object mapping and Flyway for versioned schema changes. The schema is normalised around workspaces, projects, tasks, sprints and the GitHub traceability chain. This document is the reference for tables, relationships, constraints and operational rules.

## 1. Conventions

- **Database:** `DevFlow` (development), `DevFlowTest` (manual test database). The automated suite uses in-memory H2 with `ddl-auto=create-drop`.
- **Migration source of truth:** `backend/src/main/resources/db/migration/V1__initial_schema.sql`. Hibernate never creates production tables (`ddl-auto: none`).
- **Primary keys:** `BIGINT IDENTITY(1,1)`, mapped as `Long`.
- **Timestamps:** `Instant` stored as `DATETIMEOFFSET(6)`, created in UTC.
- **Business keys:** unique constraints on `users.email`, `workspaces.slug`, `(workspace_id, project_key)`, `(project_id, name)` for sprints, `(workspace_id, user_id)` for membership, and webhook delivery IDs.
- **Enums:** stored as `NVARCHAR` plus a `CHECK` constraint, never as ordinal integers.
- **Named constraints:** `pk_`, `fk_`, `uq_`, `ck_`, `df_`, `ix_` prefixes make errors and reviews easier to read.
- **Audit columns:** every domain table inherits `created_at` and `updated_at` from `BaseEntity`.
- **Soft archive:** tasks use `is_archived` instead of hard deletion once work has history.

## 2. Entity-relationship diagram

```mermaid
erDiagram
    USERS ||--o{ WORKSPACES : owns
    USERS ||--o{ WORKSPACE_MEMBERS : joins
    USERS ||--o{ PROJECT_MEMBERS : participates
    USERS ||--o{ TASKS : reports
    USERS ||--o{ TASKS : assigned
    USERS ||--o{ TASK_COMMENTS : writes
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : acts

    WORKSPACES ||--o{ WORKSPACE_MEMBERS : has
    WORKSPACES ||--o{ WORKSPACE_INVITATIONS : issues
    WORKSPACES ||--o{ PROJECTS : contains
    WORKSPACES ||--o{ GITHUB_REPOSITORIES : connects
    WORKSPACES ||--o{ ACTIVITY_LOGS : records
    WORKSPACES ||--o{ AUDIT_LOGS : audits

    PROJECTS ||--o{ PROJECT_MEMBERS : includes
    PROJECTS ||--o{ TASKS : contains
    PROJECTS ||--o{ SPRINTS : plans
    PROJECTS ||--o{ LABELS : defines

    TASKS ||--o{ TASK_COMMENTS : discusses
    TASKS ||--o{ TASK_BRANCHES : links
    TASKS ||--o{ PULL_REQUESTS : delivers
    TASKS }o--o{ LABELS : tagged
    TASKS ||--o{ ACTIVITY_LOGS : narrates

    SPRINTS ||--o{ SPRINT_TASKS : commits
    TASKS ||--o{ SPRINT_TASKS : assigned

    GITHUB_REPOSITORIES ||--o{ PULL_REQUESTS : receives
    GITHUB_REPOSITORIES ||--o{ TASK_BRANCHES : hosts
    WEBHOOK_EVENTS }o--|| GITHUB_REPOSITORIES : names
```

`WEBHOOK_EVENTS.repository_full_name` is a logical reference, not a foreign key, because GitHub can deliver an event before the repository is connected or after it is disconnected. The payload and delivery remain valuable for investigation.

## 3. Tables

### Identity and tenancy

| Table | Purpose | Key columns and constraints |
| --- | --- | --- |
| `users` | Global accounts | `email` unique; `password_hash` BCrypt; `status` ACTIVE/DISABLED |
| `workspaces` | Top-level tenant boundary | `slug` unique; `owner_id` FK -> users |
| `workspace_members` | User's role in a workspace | unique `(workspace_id, user_id)`; role WORKSPACE_OWNER/PROJECT_MANAGER/DEVELOPER; cascades with workspace |
| `workspace_invitations` | Single-use email invitations | `token` unique; `accepted_at`; expiry; role check |
| `audit_logs` | Administrative and authentication history | workspace nullable; actor nullable; action, summary, IP, user agent |

Workspace membership is the authorisation root. A user can belong to several workspaces with different roles. Deleting a workspace cascades membership and invitations; project and task rows are protected by service rules and foreign keys.

### Delivery work

| Table | Purpose | Key columns and constraints |
| --- | --- | --- |
| `projects` | A stream of work inside a workspace | unique `(workspace_id, project_key)`; owner FK; status ACTIVE/ON_HOLD/COMPLETED/ARCHIVED; `next_task_number` allocates keys under a row lock |
| `project_members` | Highlighted project team | unique `(project_id, user_id)` |
| `tasks` | Unit of delivery | `task_key` global business key; FK project, reporter, optional assignee/sprint; status, priority, due date, archived, `version` |
| `task_comments` | Discussion | FK task, author; edited flag |
| `labels` | Project-scoped tags | unique `(project_id, name)`; colour hex |
| `task_labels` | Many-to-many join | composite PK `(task_id, label_id)` |
| `sprints` | Time-boxed plan | unique `(project_id, name)`; dates check; status PLANNED/ACTIVE/COMPLETED |
| `sprint_tasks` | Sprint commitment history | unique `(sprint_id, task_id)`; task FK; assignment timestamp |

`tasks.task_key` is generated as `<PROJECT_KEY>-<number>`. The project row is locked (`SELECT ... FOR UPDATE` via `findByIdForUpdate`) while incrementing `next_task_number`, so concurrent creates cannot allocate the same key.

Task status values: `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `BLOCKED`. Priority values: `LOW`, `MEDIUM`, `HIGH`, `URGENT`.

### GitHub traceability

| Table | Purpose | Key columns and constraints |
| --- | --- | --- |
| `github_repositories` | Connected repositories | unique `(workspace_id, full_name)`; project FK; demo flag; active flag; webhook flag |
| `pull_requests` | Pull request snapshots | unique `(repository_id, number)`; optional task FK; state OPEN/CLOSED/MERGED; author, branches, counts, timestamps |
| `task_branches` | Branch links | unique `(task_id, name)`; repository FK |
| `webhook_events` | Delivery audit and idempotency | `delivery_id` unique; event/action; payload; simulated flag; status RECEIVED/PROCESSED/IGNORED/FAILED; error message |

Pull requests link to tasks when the PR title, head branch or body contains the project key and number, for example `DEV-105` or `feature/DEV-105-webhook-signatures`. A merged PR completes a linked, non-archived task regardless of its current status, treating the merge as an external completion signal. See `docs/GITHUB_INTEGRATION.md` for the exact rule.

### Activity and notifications

| Table | Purpose | Key columns and constraints |
| --- | --- | --- |
| `activity_logs` | Human-readable project/task history | workspace, optional project and task, actor, action, entity reference, summary |
| `notifications` | Per-user inbox | user FK, type, title, body, link, `read_at` |

Activity and audit rows are append-only in normal operation. Notifications are marked read but retained so the inbox can show history.

## 4. Indexes

The migration includes indexes for the access patterns used by the UI and analytics:

| Index | Supports |
| --- | --- |
| `ix_workspace_members_user` | "which workspaces can this user see?" |
| `ix_workspace_invitations_workspace` / `_email` | pending invitation lookups |
| `ix_projects_workspace_status` | project directory filters |
| `ix_tasks_project_status` | board and task list by status |
| `ix_tasks_project_assignee` | "my tasks" and workload |
| `ix_tasks_project_due` | overdue queries |
| `ix_tasks_sprint` | sprint rollups |
| `ix_task_comments_task_created` | comment thread ordering |
| `ix_task_labels_label` | filter tasks by label |
| `ix_sprint_tasks_task` | sprint membership for a task |
| `ix_github_repositories_project` | repository cards and settings |
| `ix_pull_requests_task` | task detail development panel |
| `ix_pull_requests_repo_state` | repository PR list by state |
| `ix_task_branches_repo` | branch list by repository |
| `ix_webhook_events_status` | failed-delivery inspection |
| `ix_webhook_events_received` | newest deliveries |
| `ix_notifications_user_read` | unread badge and inbox |
| `ix_notifications_user_created` | newest notifications |
| `ix_activity_logs_*_created` | project, workspace and task activity feeds |
| `ix_audit_logs_workspace_created` | workspace audit page |

## 5. Deletion and integrity rules

- **Tasks:** hard delete is allowed only for `BACKLOG` tasks with no branches or pull requests. Anything else must be archived, preserving comments, activity and GitHub links.
- **Projects:** are not hard-deleted through the UI; status changes to `ARCHIVED` or `COMPLETED` stop new task creation.
- **Workspace:** deleting the row cascades members and invitations. The UI exposes this only to the workspace owner.
- **Repository disconnect:** marks/removes the connection while keeping pull request history for audit; webhook events remain.
- **Invitations:** single-use. Accepting an invitation marks `accepted_at`, creates a membership and cannot be replayed.
- **Users:** are not deleted through the product; disabling the account is the intended operational path.

## 6. Seeding

`DemoDataSeeder` runs only when `SEED_DEMO_DATA=true` and the workspace slug `northstar-labs` is absent. It creates:

- Five users: owner, project manager and three developers.
- One workspace, three projects (`DEV`, `PAY`, `MOB`), project membership and labels.
- Sprints, tasks, comments, activity and audit entries with relative historical timestamps.
- Three demo GitHub repositories with pull requests, branches and webhook events, including one failed delivery to demonstrate failure visibility.

The seeder is idempotent by workspace presence and is disabled in the test profile. It never calls GitHub.

Demo passwords are documented in the README. They are local-only fixtures and must never be reused in a deployed environment.

## 7. Migrations

1. Add a new file: `V2__describe_change.sql`.
2. Write forward-only SQL Server DDL. Do not edit `V1` after it has been applied anywhere.
3. Test against a disposable database first:
   - stop the backend;
   - point `DB_NAME` at a scratch database;
   - start the backend and confirm Flyway applies from zero.
4. Run `./mvnw test`; integration tests exercise entities against H2.
5. Update this document and `docs/ARCHITECTURE.md` if the model changed.

Flyway is configured with `validate-on-migrate: true` and no baseline, so checksum drift or an unmanaged schema fails fast.

## 8. SQL Server notes

- The JDBC URL uses `encrypt=true;trustServerCertificate=true` for local development. In production, install a trusted certificate and remove `trustServerCertificate`.
- The convenience local setup grants `devflow_app` `db_owner` on both local databases so Flyway can migrate without extra steps. That is **not** least privilege. `database/least-privilege.sql` creates a separate `devflow_migrator` login with `db_owner` and reduces the runtime login to `db_datareader`/`db_datawriter`. Configure `DB_MIGRATION_USERNAME` and `DB_MIGRATION_PASSWORD` afterwards. The existing local database was not altered during the security audit without owner approval.
- SQL Server rejects duplicate columns in `ORDER BY`. Derived repository methods therefore avoid embedded `OrderBy` clauses when a `Pageable` already carries a sort; `PageRequestFactory.withDefaultSort` normalises unsorted callers.
- `DATETIMEOFFSET(6)` preserves UTC instants without relying on the server's local time zone.

## 9. Useful queries

```sql
-- Board snapshot for one project
SELECT t.task_key, t.title, t.status, t.priority, u.display_name AS assignee
FROM tasks t
LEFT JOIN users u ON u.id = t.assignee_id
WHERE t.project_id = 1 AND t.is_archived = 0
ORDER BY t.status, t.task_number;

-- Workspace membership check
SELECT wm.role
FROM workspace_members wm
JOIN workspaces w ON w.id = wm.workspace_id
WHERE w.slug = 'northstar-labs' AND wm.user_id = 1;

-- Failed GitHub deliveries
SELECT delivery_id, event_type, action, error_message, created_at
FROM webhook_events
WHERE status = 'FAILED'
ORDER BY created_at DESC;

-- Unread notifications for a user
SELECT id, title, body, created_at
FROM notifications
WHERE user_id = 1 AND read_at IS NULL
ORDER BY created_at DESC;
```
