# API Reference

Base path: `/api`. Requests and responses are JSON unless noted. All workspace-scoped routes require an authenticated session and membership of the workspace in the path.

## 1. Conventions

### Authentication

- Session cookie: `DEVFLOW_SESSION` (HttpOnly, SameSite=Lax).
- CSRF cookie: `XSRF-TOKEN` (readable by the SPA).
- State-changing requests must send `X-XSRF-TOKEN: <cookie value>`.
- The GitHub webhook endpoint is the only state-changing route that does not use CSRF; it is authenticated by an HMAC signature.

A browser flow starts with:

```http
GET /api/auth/csrf
```

which sets the CSRF cookie. The frontend then sends the cookie value in the header on POST/PUT/PATCH/DELETE.

### Pagination

List endpoints that can grow return:

```json
{
  "content": [],
  "page": 0,
  "size": 20,
  "totalElements": 0,
  "totalPages": 0,
  "first": true,
  "last": true
}
```

Page size is capped at 100. Task and project lists accept `sort=<property>,asc|desc` with a server-side allow-list.

### Errors

```json
{
  "timestamp": "2026-12-01T12:00:00Z",
  "status": 422,
  "code": "BUSINESS_RULE",
  "message": "Cannot move a task from TODO to DONE.",
  "path": "/api/workspaces/1/projects/1/tasks/42/status",
  "requestId": "b1f0...",
  "fieldErrors": []
}
```

| Status | Codes | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR`, `BAD_REQUEST` | Invalid body or query value; `fieldErrors` explains which field |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `SESSION_EXPIRED`, `INVALID_WEBHOOK_SIGNATURE` | Not signed in, bad login, expired/revoked session, or bad webhook signature |
| 403 | `FORBIDDEN` | Authenticated but the workspace role does not allow the action |
| 404 | `NOT_FOUND` | Unknown resource, or a resource in another workspace (deliberately indistinguishable) |
| 409 | `CONFLICT`, `STALE_WRITE`, `CONSTRAINT_VIOLATION` | Duplicate key, stale task version, or database constraint |
| 422 | `BUSINESS_RULE` | The request is well-formed but violates workflow/project rules |
| 502 | `GITHUB_ERROR` | GitHub rejected a live API call |

Every response carries an `X-Request-Id` header; unexpected errors log the same ID.

## 2. Authentication

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/auth/csrf` | Public | Returns the CSRF header/parameter names and token; sets `XSRF-TOKEN` |
| POST | `/auth/register` | Public | Creates an account; optionally accepts `invitationToken` |
| POST | `/auth/login` | Public | Email/password; starts a session |
| POST | `/auth/logout` | Authenticated | Invalidates the session |
| GET | `/auth/me` | Authenticated | Current user and workspace memberships |
| PATCH | `/auth/profile` | Authenticated | Display name and job title |
| POST | `/auth/password` | Authenticated | Current password plus new password |

### Login example

```http
POST /api/auth/login
Content-Type: application/json
X-XSRF-TOKEN: <token>

{"email":"owner@devflow.local","password":"Demo!Pass2026"}
```

```json
{
  "user": {
    "id": 1,
    "email": "owner@devflow.local",
    "displayName": "Naledi Mokoena",
    "jobTitle": "Head of Engineering",
    "createdAt": "2026-09-02T08:00:00Z"
  },
  "workspaces": [
    {"id": 1, "name": "Northstar Labs", "slug": "northstar-labs", "role": "WORKSPACE_OWNER"}
  ]
}
```

Login attempts are rate-limited per client (10/minute by default). Failed attempts return `401 INVALID_CREDENTIALS` without revealing whether the email exists. A successful password change expires every session for the account, including the caller's; the next authenticated request returns `401 SESSION_EXPIRED`.

## 3. Workspaces and people

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/workspaces` | Authenticated | Workspaces the caller belongs to |
| POST | `/workspaces` | Authenticated | Creator becomes workspace owner |
| GET | `/workspaces/{workspaceId}` | Member | Workspace details and caller role |
| PATCH | `/workspaces/{workspaceId}` | Owner | Name and description |
| GET | `/workspaces/{workspaceId}/members` | Member | Team directory |
| PATCH | `/workspaces/{workspaceId}/members/{userId}` | Owner | Change role |
| DELETE | `/workspaces/{workspaceId}/members/{userId}` | Owner | Remove a non-owner member |
| GET | `/workspaces/{workspaceId}/invitations` | Owner | Pending invitations |
| POST | `/workspaces/{workspaceId}/invitations` | Owner | Create a single-use invite |
| DELETE | `/workspaces/{workspaceId}/invitations/{invitationId}` | Owner | Revoke |
| GET | `/workspaces/{workspaceId}/audit-logs` | Owner | Paginated administrative audit trail |
| GET | `/invitations/{token}` | Public | Preview an invitation |
| POST | `/invitations/{token}/accept` | Authenticated | Accept for the signed-in email |

The invitation preview deliberately masks the recipient's email (for example `n***@example.com`) and never exposes the token in logs.

## 4. Projects

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/workspaces/{id}/projects` | Member | Paginated directory; `status`, `q`, `page`, `size` |
| POST | `/workspaces/{id}/projects` | Manager/owner | `name`, `key`, `description`, `ownerId`, dates |
| GET | `/workspaces/{id}/projects/{projectId}` | Member | Project, members and labels |
| PUT | `/workspaces/{id}/projects/{projectId}` | Manager/owner | Full update |
| GET | `/workspaces/{id}/projects/{projectId}/members` | Member | Project team |
| POST | `/workspaces/{id}/projects/{projectId}/members` | Manager/owner | Add workspace member |
| DELETE | `/workspaces/{id}/projects/{projectId}/members/{userId}` | Manager/owner | Remove member (owner cannot be removed) |
| GET | `/workspaces/{id}/projects/{projectId}/labels` | Member | Labels |
| POST | `/workspaces/{id}/projects/{projectId}/labels` | Manager/owner | Create label |
| PUT | `/workspaces/{id}/projects/{projectId}/labels/{labelId}` | Manager/owner | Rename/recolour |
| DELETE | `/workspaces/{id}/projects/{projectId}/labels/{labelId}` | Manager/owner | Remove from all tasks |
| GET | `/workspaces/{id}/projects/{projectId}/activity` | Member | Paginated activity feed |

Project keys are 2-10 uppercase letters/digits, immutable after creation, and unique per workspace.

## 5. Tasks and board

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/workspaces/{id}/projects/{pid}/tasks` | Member | Filters: status, priority, assigneeId, unassigned, labelId, sprintId, q, archived, overdue, page, size, sort |
| GET | `/workspaces/{id}/projects/{pid}/board` | Member | All non-archived tasks for the board, grouped client-side |
| POST | `/workspaces/{id}/projects/{pid}/tasks` | Member | Creates a task and allocates `<KEY>-<n>` |
| GET | `/workspaces/{id}/projects/{pid}/tasks/{taskId}` | Member | Task, comments, branches, PRs, activity |
| PUT | `/workspaces/{id}/projects/{pid}/tasks/{taskId}` | Member | Full update with `version`; developers cannot change sprint |
| PATCH | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/status` | Member | Workflow transition with `version` |
| POST | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/archive` | Member | Archive |
| POST | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/restore` | Member | Restore |
| DELETE | `/workspaces/{id}/projects/{pid}/tasks/{taskId}` | Member | Only BACKLOG tasks with no GitHub links |
| GET | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/activity` | Member | Paginated activity |
| GET | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/comments` | Member | Comment thread |
| POST | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/comments` | Member | Add comment |
| PATCH | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/comments/{commentId}` | Author | Edit own comment |
| DELETE | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/comments/{commentId}` | Author | Delete own comment |

### Create task

```http
POST /api/workspaces/1/projects/1/tasks
Content-Type: application/json
X-XSRF-TOKEN: <token>

{
  "title": "Validate card expiry on the server",
  "description": "Reject expired cards before authorisation.",
  "priority": "HIGH",
  "assigneeId": 4,
  "sprintId": 2,
  "dueDate": "2026-12-20",
  "labelIds": [1, 3]
}
```

A task created into an active sprint starts in `TODO`; otherwise it starts in `BACKLOG`. The reporter is the signed-in user.

### Change status

```http
PATCH /api/workspaces/1/projects/1/tasks/42/status
Content-Type: application/json
X-XSRF-TOKEN: <token>

{"status":"IN_REVIEW","version":3}
```

The response is the updated task with a new `version`. A stale version returns `409 CONFLICT`; an invalid workflow move returns `422 BUSINESS_RULE`.

## 6. Sprints

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/workspaces/{id}/projects/{pid}/sprints` | Member | Newest first |
| GET | `/workspaces/{id}/projects/{pid}/sprints/active` | Member | Active sprint and committed tasks |
| GET | `/workspaces/{id}/projects/{pid}/sprints/{sprintId}` | Member | Sprint detail |
| POST | `/workspaces/{id}/projects/{pid}/sprints` | Manager/owner | Create planned sprint |
| PUT | `/workspaces/{id}/projects/{pid}/sprints/{sprintId}` | Manager/owner | Update planned sprint |
| POST | `/workspaces/{id}/projects/{pid}/sprints/{sprintId}/start` | Manager/owner | Moves backlog tasks to TODO, starts sprint |
| POST | `/workspaces/{id}/projects/{pid}/sprints/{sprintId}/complete` | Manager/owner | Completes and rolls unfinished work |
| POST | `/workspaces/{id}/projects/{pid}/sprints/{sprintId}/tasks` | Manager/owner | Commit a task |
| DELETE | `/workspaces/{id}/projects/{pid}/sprints/{sprintId}/tasks/{taskId}` | Manager/owner | Remove commitment |

Only one sprint per project can be active. Sprint tasks are stored in `sprint_tasks` so commitment history remains auditable.

## 7. GitHub integration

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/workspaces/{id}/github/status` | Member | Mode, token/webhook readiness, demo flag |
| GET | `/workspaces/{id}/github/available-repositories` | Manager/owner | Live: GitHub API; demo: whitelisted fixtures |
| GET | `/workspaces/{id}/repositories` | Member | Connected repositories |
| POST | `/workspaces/{id}/repositories` | Manager/owner | Connect `{fullName, projectId}` |
| GET | `/workspaces/{id}/repositories/{repositoryId}` | Member | Repository, PRs and recent webhook events |
| DELETE | `/workspaces/{id}/repositories/{repositoryId}` | Manager/owner | Disconnect |
| POST | `/workspaces/{id}/repositories/{repositoryId}/webhook` | Manager/owner | Create/register webhook (live only) |
| POST | `/workspaces/{id}/repositories/{repositoryId}/sync` | Manager/owner | Import/update pull requests (live only) |
| GET | `/workspaces/{id}/projects/{pid}/pull-requests` | Member | Project-level PR feed |
| POST | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/branches` | Member | Link a branch by name |
| DELETE | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/branches/{branchId}` | Member | Unlink |
| POST | `/workspaces/{id}/projects/{pid}/tasks/{taskId}/pull-requests` | Member | Link a PR by number |
| POST | `/workspaces/{id}/github/demo-events` | Manager/owner | Simulate `opened`, `merged`, `closed` or `reopened` |
| POST | `/api/webhooks/github` | GitHub | HMAC-verified webhook; no session/CSRF |

### Webhook request

```http
POST /api/webhooks/github
X-GitHub-Event: pull_request
X-GitHub-Delivery: 72d3162e-cc78-11e3-81ab-4c9367dc0958
X-Hub-Signature-256: sha256=<hex digest>
Content-Type: application/json

{ "action": "closed", "pull_request": { "merged": true, ... } }
```

Responses: `{ "deliveryId": "...", "status": "PROCESSED" | "IGNORED" | "FAILED" | "DUPLICATE" }`. An invalid signature returns `401 INVALID_WEBHOOK_SIGNATURE`. Duplicate processed/ignored deliveries return `DUPLICATE` without reprocessing. Payloads over 1,000,000 bytes and delivery IDs over 80 characters are rejected with `422 BUSINESS_RULE`; a failed processor stores a generic error and keeps the detail in the server log.

### Demo event

```http
POST /api/workspaces/1/github/demo-events
X-XSRF-TOKEN: <token>

{"repositoryId": 1, "number": 190, "action": "merged"}
```

Demo events run through the real signature-independent processing path, are stored with `simulated=true`, and are rejected if the server is in live mode.

## 8. Notifications

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/notifications` | Authenticated | Paginated inbox; `unreadOnly` optional |
| GET | `/notifications/unread-count` | Authenticated | Badge count |
| POST | `/notifications/{notificationId}/read` | Owner | Mark one read |
| POST | `/notifications/read-all` | Authenticated | Mark all read |
| GET | `/notifications/stream` | Authenticated | SSE stream of signal events (`text/event-stream`) |

The stream sends a signal, not the notification payload. The client re-fetches persisted notifications after each signal, so a reconnect or dropped event cannot lose data.

## 9. Analytics and dashboard

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/workspaces/{id}/dashboard` | Member | Summary metrics, active projects, recent activity, notifications |
| GET | `/workspaces/{id}/projects/{pid}/analytics` | Member | Status/priority mix, completion trend, workload, sprint health |

Analytics are computed from live SQL aggregates, not stored chart snapshots.

## 10. Health and documentation

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/actuator/health` | Public | Liveness/readiness summary |
| GET | `/actuator/info` | Public | Build information |
| GET | `/v3/api-docs` | Public | OpenAPI JSON |
| GET | `/swagger-ui.html` | Public | Interactive API explorer (local development) |

## 11. cURL smoke test

```bash
# 1. Get a CSRF cookie and token
curl -c cookies.txt http://localhost:8080/api/auth/csrf

# 2. Sign in (extract XSRF-TOKEN from cookies.txt first)
curl -b cookies.txt -c cookies.txt \
  -H "Content-Type: application/json" \
  -H "X-XSRF-TOKEN: <token>" \
  -d '{"email":"owner@devflow.local","password":"Demo!Pass2026"}' \
  http://localhost:8080/api/auth/login

# 3. Read the workspace dashboard
curl -b cookies.txt http://localhost:8080/api/workspaces/1/dashboard
```

The Vite dev server proxies `/api` to port 8080, so the browser can use relative URLs.
