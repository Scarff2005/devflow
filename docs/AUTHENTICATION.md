# Authentication and Authorisation

DevFlow uses server-side sessions, BCrypt password hashing, CSRF protection, rate limiting and workspace-scoped role checks. The frontend never stores a credential or token in local storage.

## 1. Threat model

The design assumes:

- The browser and network are untrusted; HTTPS is expected outside local development.
- Users may tamper with IDs, request bodies and hidden fields.
- A signed-in user may belong to several workspaces and must not read another workspace's data by guessing an ID.
- GitHub payloads are untrusted until the HMAC signature verifies.
- Local demo credentials are public knowledge and suitable only for a local fixture dataset.

Explicitly out of scope: malware on the client machine, a compromised database, and organisation-wide SSO.

## 2. Passwords

- Hash: **BCrypt with strength 12** (`BCryptPasswordEncoder(12)`).
- Stored column: `users.password_hash`, never returned by any API.
- Policy (`@StrongPassword` plus `PasswordPolicy`):
  - 10–72 characters;
  - at least one uppercase and one lowercase letter;
  - at least one digit and one symbol;
  - no whitespace;
  - must not contain the local part of the email address (when that part is at least four characters).
- Login errors are deliberately generic: “Incorrect email or password.” The server does not reveal whether the email exists.
- Password change requires the current password and applies the same policy to the new one.
- A successful password change expires every registered session for the account, including the current one. The SPA signs out and sends the user back to the login screen.
- There is no password-reset email flow in this build; a production deployment should add one with single-use, expiring tokens.

## 3. Sessions

| Property | Value |
| --- | --- |
| Cookie | `DEVFLOW_SESSION` |
| Storage | HttpOnly server-side session (Tomcat) |
| SameSite | `Lax` |
| Secure | `SESSION_COOKIE_SECURE=true` in HTTPS deployments |
| Timeout | `SESSION_TIMEOUT` (default `8h`) |
| Fixation | `migrateSession()` plus explicit `changeSessionId()` on login/registration |
| Logout | `POST /api/auth/logout` invalidates the session and clears the context |
| Password change | Expires every registered session for the account |
| Concurrent sessions | Hard cap of 20 registered sessions per account |
| Session context | Saved explicitly after authentication; no anonymous session is created just to issue a CSRF token |

Sessions are stored in memory. Restarting the backend signs everyone out, which is expected locally. A multi-instance deployment needs sticky sessions or Spring Session backed by JDBC/Redis.

## 4. CSRF

- `CookieCsrfTokenRepository` with a readable `XSRF-TOKEN` cookie.
- The SPA sends it as `X-XSRF-TOKEN`.
- `CsrfCookieFilter` forces token materialisation because Spring Security 6 defers token creation.
- Every state-changing browser request (POST/PUT/PATCH/DELETE) is checked.
- The GitHub webhook route is exempt because it is authenticated by an HMAC signature over the raw body, not by a browser session.
- On a `403`, the API client refreshes the CSRF token once and retries the request; a second failure is surfaced normally.

CSRF protects against a malicious site causing a signed-in browser to submit a state-changing request. It is not a substitute for authorisation, which is enforced again in the service layer.

## 5. Login rate limiting

`LoginRateLimitFilter` applies a fixed one-minute window per client IP and endpoint (`/api/auth/login` and `/api/auth/register`):

- default limit: 10 requests/minute per IP per endpoint;
- over the limit: `429 RATE_LIMITED` plus `Retry-After: 60`;
- in-memory map bounded at 20,000 keys, cleared if it grows beyond that.

Limitations: the key uses `request.getRemoteAddr()`, so a reverse proxy must set the client address correctly; a clustered deployment needs a shared counter (for example Redis). The limiter is a speed bump against credential stuffing, not a substitute for account lockout or MFA.

## 6. Roles

Roles are workspace-scoped, not global Spring authorities. `AppUserPrincipal` carries only the authenticated user identity; the workspace role is looked up for each request.

| Role | Capabilities |
| --- | --- |
| `WORKSPACE_OWNER` | Everything a manager can do, plus workspace identity, members, roles, invitations and audit logs |
| `PROJECT_MANAGER` | Create/update projects, manage project members and labels, create/start/complete sprints, connect repositories, simulate demo events, move tasks between sprints |
| `DEVELOPER` | View workspace/projects/team, create and edit tasks, move tasks through the workflow, comment, link branches/PRs, read analytics and GitHub data |

Enforcement lives in `AccessService`:

```java
requireMember(workspaceId);   // 404 if not a member (does not disclose existence)
requireManager(workspaceId);  // 403 for developers
requireOwner(workspaceId);    // 403 for managers and developers
requireProject(workspaceId, projectId);
requireTask(workspaceId, projectId, taskId);
```

Controllers and services must never load a workspace-scoped row by ID alone. The parent chain is always part of the query:

```text
workspaceId -> membership
projectId   -> project in workspace
taskId      -> task in project
repoId      -> repository in workspace
```

This is the IDOR defence: a valid ID from another workspace returns `404`, not the row.

## 7. Registration and invitations

1. An owner creates an invitation with an email and role. The token is random and single-use, expires after seven days, and is returned once to the owner.
2. The recipient opens `/invitations/{token}`. The public preview masks the email and never exposes password material.
3. If the visitor is not signed in, login/register preserves the invitation token.
4. Registration with `invitationToken` creates the user and membership in one transaction. If the invitation is invalid, expired, already accepted or addressed to a different email, the whole registration rolls back.
5. The invitation is marked accepted and cannot be replayed.

Seeded demo invitation: `demo-invitation-northstar-2026` (for `new.developer@example.com`). It is a fixture, not a production secret. Demo seeding is opt-in and the seeder refuses to run outside localhost unless `ALLOW_REMOTE_DEMO_SEED=true` is deliberately set.

## 8. Workspace isolation in practice

A signed-in developer can attempt:

```http
GET /api/workspaces/999/dashboard
PATCH /api/workspaces/999
GET /api/workspaces/999/projects/1/tasks/1
```

The membership lookup fails first and returns `404 NOT_FOUND`, so the caller cannot distinguish “workspace does not exist” from “workspace exists but you are not a member.” The same rule applies to project, task, repository and invitation lookups.

The test suite covers:

- an unauthenticated request returning `401`;
- a developer receiving `403` on a workspace update;
- an owner succeeding on the same update;
- a non-member receiving `404` for another workspace;
- a valid project ID under the wrong workspace returning `404`;
- task status updates through the wrong workspace returning `404`.

## 9. Webhook authentication

The GitHub webhook route is intentionally outside session and CSRF authentication:

- it requires `X-GitHub-Event`, `X-GitHub-Delivery` and `X-Hub-Signature-256`;
- the signature is HMAC-SHA256 over the exact raw body using `GITHUB_WEBHOOK_SECRET`;
- comparison uses `MessageDigest.isEqual` (constant time);
- missing, malformed or mismatched signatures fail closed with `401`;
- delivery IDs provide idempotency; duplicate processed/ignored events return `DUPLICATE`.

No GitHub token is used to validate an inbound webhook, and no webhook secret is ever sent to the browser.

## 10. Production checklist

- [ ] Serve the SPA and API over HTTPS only.
- [ ] Set `SESSION_COOKIE_SECURE=true`, `FORWARD_HEADERS_STRATEGY=framework` behind a trusted proxy, and a strong `APP_PUBLIC_BASE_URL`.
- [ ] Replace the demo SQL login with a least-privilege application login and a separate Flyway login (`database/least-privilege.sql`).
- [ ] Set `SEED_DEMO_DATA=false` and `ALLOW_REMOTE_DEMO_SEED=false`.
- [ ] Set `SPRINGDOC_ENABLED=false`; keep Actuator health-only.
- [ ] Rotate `GITHUB_WEBHOOK_SECRET` and store it in a secret manager.
- [ ] Put the API behind a reverse proxy that forwards the real client IP and does not buffer SSE.
- [ ] Move rate limiting and sessions to shared stores if running more than one instance.
- [ ] Add account lockout/MFA and a password-reset flow for a public deployment.
- [ ] Review CORS allowed origins; never use `*` with credentials.
- [ ] Back up SQL Server and test restores.
- [ ] Monitor `401/403/429` rates and webhook `FAILED` events.
- [ ] Read `docs/SECURITY_AUDIT.md` and accept or remediate the recorded risks.
