# Learning Guide

This guide is a reading path through DevFlow for someone who wants to understand how a production-style full-stack application fits together. It assumes familiarity with Java, SQL and React basics, but not with Spring Security or TanStack Query internals.

Each chapter names the files worth opening and ends with an exercise. Do the exercises against a local copy; the demo data is disposable.

## 1. Start with the running system

```powershell
.\scripts\check-environment.ps1
.\scripts\start-backend.ps1     # terminal 1
.\scripts\start-frontend.ps1    # terminal 2
```

Open `http://localhost:5173` and sign in as `owner@devflow.local` / `Demo!Pass2026`.

Things to notice:

- The dashboard is not a static mock: every number comes from `/api/workspaces/1/dashboard`.
- The project board, task detail, analytics and repository pages all use the same workspace ID and slug.
- The GitHub page says **Demo mode**. That label is a product requirement, not decoration.

**Exercise:** open DevTools → Network, filter `Fetch/XHR`, and reload the dashboard. List every request and which UI region it feeds.

## 2. Follow one request end to end

Trace `GET /api/workspaces/1/dashboard`:

1. `SecurityConfig` — is the route authenticated? How does the session get loaded?
2. `AnalyticsController.dashboard` — what IDs arrive from the path?
3. `AnalyticsService.dashboard` — where is `AccessService` called?
4. `AccessService.requireMember` — why does a missing membership return 404 rather than 403?
5. Repositories and projections — which queries produce the metrics?
6. `MapperService` / DTO records — why are entities not returned directly?

**Exercise:** add a temporary `log.info` in `AccessService.requireMember` and watch it fire for every dashboard request. Remove it afterwards.

## 3. The tenancy boundary

Read `AccessService` in full. Every method follows the same shape:

```text
authenticated user -> workspace membership -> parent resource in that workspace -> child resource
```

Then read:

- `WorkspaceMemberRepository.findByWorkspaceIdAndUserId`
- `ProjectRepository.findByIdAndWorkspaceId`
- `TaskRepository.findDetailedById(projectId, taskId)`
- `GithubRepositoryRepository.findByIdAndWorkspaceId`

The child lookup always includes the parent ID. That is why guessing `taskId=999` from another project fails even when the task exists.

**Exercise:** using an HTTP client, sign in as `dev@devflow.local`, then request a project from a workspace you do not belong to. Confirm `404`, not `403`. Explain why the API hides existence.

## 4. Session authentication and CSRF

Read in this order:

1. `AuthController` and `AuthService.login`
2. `AppUserPrincipal` and `CustomUserDetailsService`
3. `SecurityConfig`
4. `CsrfCookieFilter`
5. `frontend/src/lib/api.ts`

Questions to answer while reading:

- Where is the `SecurityContext` saved to the session?
- Why does `AppUserPrincipal` carry no workspace role?
- Why does the frontend read a cookie instead of receiving a token in JSON?
- What happens on the first mutating request after a cold start?
- Why is the webhook route exempt from CSRF?

**Exercise:** delete the `XSRF-TOKEN` cookie in DevTools and try to archive a task. Observe the 403, then watch the client fetch `/auth/csrf` and retry. (The current client retries automatically, so use the Network panel to see both attempts.)

## 5. Password hashing and policy

Read `AuthService.register`, `StrongPasswordValidator` and `PasswordPolicy`.

- BCrypt is intentionally slow; hashing happens once at registration/change, not on every request.
- The policy is enforced by Bean Validation plus a service-level check that needs the email.
- Login errors do not distinguish unknown email from wrong password.

**Exercise:** write a unit test for `StrongPasswordValidator` with five valid and five invalid passwords. Decide whether a passphrase with spaces should be allowed and justify your choice.

## 6. JPA relationships and transactions

Open `Task`, `Project`, `Sprint`, `SprintTask` and `TaskService`.

Points to study:

- `@ManyToOne(fetch = LAZY)` keeps list queries from loading graphs accidentally.
- `open-in-view: false` means DTO mapping must happen inside the transaction.
- `@Version` on `Task` implements optimistic locking; the service also checks the client-supplied version for a friendly 409.
- `findByIdForUpdate` locks the project row while allocating the next task number.
- Activity and notifications are written in the same transaction as the change.

**Exercise:** create two tasks concurrently against the same project (two HTTP requests in parallel). Verify the keys are unique. Then deliberately send a stale version in a status update and inspect the error envelope.

## 7. The task workflow as a domain rule

Read the transition map in `TaskService` and the mirrored `TASK_TRANSITIONS` in `frontend/src/lib/constants.ts`.

- The backend is authoritative.
- The frontend uses the same map for immediate feedback and valid drop targets.
- `canTransition(from, to)` treats same-status as allowed for UI checks; the drag handler returns early for same-column drops.
- A merged PR is the one external event that can complete a task outside the manual map.

**Exercise:** add a new status `QA` between `IN_REVIEW` and `DONE`. Update the enum, the database check constraint (new Flyway migration), the transition maps and the board columns. Run both test suites and fix what breaks. Revert afterwards.

## 8. Flyway and schema evolution

Open `V1__initial_schema.sql`. Notice:

- explicit table and constraint names;
- `DATETIMEOFFSET(6)` for instants;
- `CHECK` constraints for enums;
- indexes aligned with the UI's access patterns;
- unique business keys.

Then look at `application.yml`: `ddl-auto: none`, `flyway.validate-on-migrate: true`.

**Exercise:** write `V2__add_task_estimate.sql` adding a nullable `estimate_hours DECIMAL(5,2)` column and a matching field in the entity/DTO. Start the backend and confirm Flyway applies it without touching V1. Then decide what the API should return for old rows.

## 9. React data flow

Read:

- `frontend/src/main.tsx` and `App.tsx`
- `context/SessionContext.tsx`
- `context/WorkspaceContext.tsx`
- `lib/queryClient.ts`
- `lib/invalidation.ts`
- `pages/BoardPage.tsx`

Questions:

- Which query keys include `workspaceId`? Why?
- What does `invalidateProjectWork` invalidate, and why not just the board?
- What happens to the optimistic card when the server rejects a move?
- How does a 401 differ from a network error in `SessionProvider`?

**Exercise:** add a "priority" filter to the board. Keep the filter in component state, pass it to the existing task search endpoint or filter the board array, and make sure changing projects resets it.

## 10. Drag and drop

Read `components/KanbanBoard.tsx` and the `@dnd-kit` usage.

- Each column is a droppable with id `column:<STATUS>`.
- Each card is draggable and carries the task in `data.current`.
- `onDragEnd` validates the target before calling `onMove`.
- `DragOverlay` renders the floating card.

**Exercise:** add keyboard sensors (`KeyboardSensor`) so the board is usable without a mouse. Test with Tab and the arrow keys. This is a good accessibility improvement.

## 11. Server-Sent Events

Read `NotificationStreamService`, `NotificationController.stream` and `frontend/src/lib/hooks.ts` (`useNotificationStream`).

- Each signed-in user gets an emitter; the service removes it on completion/timeout/error.
- Domain notifications publish after commit.
- The client treats the event as a signal and invalidates queries.
- This avoids duplicating the notification payload and tolerates reconnects.

**Exercise:** open two browser profiles, sign in as two users, assign a task to the other user, and watch the bell update without a refresh. Then stop the backend and confirm the client reconnects when it returns.

## 12. GitHub webhooks and HMAC

Read:

1. `GithubWebhookController`
2. `GithubWebhookService.handle`
3. `GithubWebhookService.verifySignature`
4. `GithubWebhookProcessor`
5. `GithubService` (connect/sync/demo)

Key ideas:

- sign the raw bytes, not a parsed object;
- compare with `MessageDigest.isEqual`;
- store the delivery before processing;
- use the delivery ID for idempotency;
- link by task key, then let a merge complete the task;
- keep simulated events explicitly labelled.

**Exercise:** compute an HMAC for a sample payload with PowerShell or Python and POST it to the webhook route with a fake delivery ID. Then repeat the same delivery and confirm `DUPLICATE`. Try a one-character payload change and confirm `401`.

## 13. Testing

Run:

```powershell
.\scripts\test-backend.ps1
.\scripts\test-frontend.ps1
```

Read:

- `ApiSecurityIntegrationTest` — authentication, roles, IDOR, login session;
- `TaskWorkflowIntegrationTest` — create, due date, invalid transition, stale version, completion;
- `GithubWebhookSignatureTest` — valid/tampered/malformed signatures;
- `frontend/src/test/api.test.ts` — CSRF header, 403 retry, error parsing;
- `LoginPage.test.tsx` and `TaskForm.test.tsx` — real user interactions.

**Exercise:** add a test that a developer cannot move a task into a sprint (the service has this rule). Then add a frontend test that a blocked card cannot be dropped into Done.

## 14. Debugging recipes

| Symptom | First checks |
| --- | --- |
| Backend exits immediately | `JAVA_HOME` points to JDK 21; `backend/.env` exists; port 8080 free |
| `Cannot open database` | SQL Server TCP enabled on 1433; login exists; `sqlcmd -S localhost,1433 -U devflow_app -d DevFlow -C` works |
| Flyway checksum error | someone edited an applied migration; restore it and add a new version |
| 401 on every API call | session cookie missing/expired; sign in again; check `SESSION_COOKIE_SECURE` against HTTP/HTTPS |
| 403 on POST | CSRF cookie missing; fetch `/api/auth/csrf`; check the `X-XSRF-TOKEN` header |
| Empty board | task filters; archived flag; project/workspace mismatch |
| GitHub says demo | `GITHUB_MODE` is not `live`, or `GITHUB_TOKEN` is blank |
| Webhook 401 | wrong secret, wrong raw body, or signature prefix |
| SSE not updating | proxy buffering; EventSource blocked; check the network stream |

## 15. Suggested reading order

1. `README.md` — run it.
2. `docs/ARCHITECTURE.md` — the map.
3. `SecurityConfig` + `AccessService` — the trust boundary.
4. `TaskService` — the main domain.
5. `docs/DATABASE.md` + `V1__initial_schema.sql` — the model.
6. `GithubWebhookService` + `GithubWebhookProcessor` — the integration.
7. `frontend/src/lib/api.ts` + `SessionContext` — the client contract.
8. `KanbanBoard` + `BoardPage` — optimistic UI.
9. Tests — the executable specification.

## 16. Ideas for extending the project

- Add task attachments with object storage and virus scanning.
- Add a real CI status panel using GitHub check runs.
- Replace in-memory sessions and rate limiting with Redis.
- Add a scheduled GitHub reconciliation job for missed webhooks.
- Add optimistic concurrency to comments and project settings.
- Add keyboard drag-and-drop and a full accessibility audit.
- Add Playwright end-to-end tests against a seeded SQL Server.
- Add per-workspace audit export (CSV) with background jobs.
- Add notifications for mentions and review requests.

Pick one, write the failing test first, and keep the workspace boundary intact.
