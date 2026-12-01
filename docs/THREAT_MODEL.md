# DevFlow Threat Model

This is a pragmatic threat model for a single-node, session-authenticated
delivery platform. It describes the assets worth protecting, where trust
changes, who might attack, and which controls exist. It is not a guarantee that
the listed threats are the only ones.

## Assets

| Asset | Why it matters |
| --- | --- |
| User credentials and sessions | Account takeover gives access to workspace data and actions |
| Workspace membership and roles | Controls project management, deletion and invitations |
| Projects, tasks, comments and sprints | Confidential delivery plans and discussions |
| Audit and activity logs | Accountability and incident reconstruction |
| GitHub token and webhook secret | Repository access and ability to inject trusted events |
| Database credentials | Read/write access to all tenant data |
| Notification stream | Per-user assignment and comment content |
| Demo fixture data | Public by design, but must never be mistaken for production data |

## Trust boundaries

1. **Browser to API** — untrusted input crosses here. The browser is not
   trusted for authorisation, validation or role checks.
2. **API to SQL Server** — the API is trusted to parameterise queries, but the
   database account should have the least privilege possible.
3. **API to GitHub** — the API holds a bearer token. Responses are external data
   and are treated as untrusted content, not instructions.
4. **GitHub to webhook endpoint** — anonymous internet input. Trust is
   established only by HMAC-SHA256 over the exact body plus delivery metadata.
5. **Vite dev server / static host to API** — cross-origin in development; the
   CORS allow-list and cookie attributes define the boundary.
6. **Operator environment** — `.env`, process environment, reverse proxy and
   database admin access. Compromise here bypasses application controls.

## Actors

| Actor | Capability | Intent assumptions |
| --- | --- | --- |
| Anonymous internet user | Can reach login, registration, invitation preview, health and the webhook endpoint | May enumerate, brute force, replay or probe |
| Authenticated developer | Member of at least one workspace; can edit tasks and comment | May attempt cross-workspace access or role escalation |
| Project manager | Can manage projects, sprints, labels and membership | May attempt owner-only actions |
| Workspace owner | Full workspace control | Trusted for that workspace, not for other workspaces |
| Malicious/compromised GitHub repository collaborator | Can open/merge pull requests in a connected repository | Can complete linked tasks by merging; cannot access DevFlow directly |
| Operator / developer with host access | Read `.env`, database, logs | Trusted; mistakes are the main risk |
| Supply-chain attacker | Compromised dependency or action tag | May execute code in build or runtime |

## Entry points

- `POST /api/auth/login`, `POST /api/auth/register`,
  `POST /api/auth/logout`, `GET /api/auth/csrf`
- `GET /api/invitations/{token}`, `POST /api/invitations/{token}/accept`
- All `/api/workspaces/**` read and write endpoints
- `GET /api/notifications/stream` (SSE)
- `POST /api/webhooks/github`
- `GET /actuator/health`
- Swagger UI and `/v3/api-docs` when `SPRINGDOC_ENABLED=true`
- Build and CI inputs: Maven Central, npm registry, GitHub Actions
- Operator inputs: `.env`, `CORS_ALLOWED_ORIGINS`, `APP_PUBLIC_BASE_URL`,
  database permissions

## Threat scenarios and controls

| Threat | Scenario | Controls | Residual risk |
| --- | --- | --- | --- |
| Credential stuffing | Many IPs try common passwords | Per-IP login limiter, generic errors, BCrypt cost 12 | No account lockout/MFA; see M-04 |
| Session theft | XSS or network interception steals the cookie | HttpOnly, SameSite=Lax, Secure configurable, CSP, no token in storage | Host must enforce HTTPS and SPA CSP |
| Session fixation | Attacker plants a session id before login | `changeSessionId` on login/registration | None identified in the reviewed path |
| CSRF | Malicious site triggers a state change | CSRF cookie/header on every mutating API call; SameSite=Lax | Webhook is exempt but HMAC-protected |
| IDOR/BOLA | User changes a workspace/project/task id | `AccessService` membership + parent scoping; `404` for non-members | New endpoints must keep using `AccessService` |
| Privilege escalation | Developer changes a role or workspace | Owner/manager checks in services; role enum cannot set a second owner | Owner account compromise remains total for that workspace |
| Mass assignment | Extra JSON fields set `owner`, `role` or `archived` | Explicit request DTOs; entities never bound directly | New DTOs must stay explicit |
| SQL injection | Search/sort strings reach SQL | JPA/Criteria parameters; sort allow-list; capped page size | No native SQL found; future native queries need review |
| Stored XSS | Task/comment content contains script | React escaping; no unsafe HTML rendering | A future rich-text/markdown feature needs sanitisation |
| Open redirect | `?next=//evil.example` after login | `safeNextPath` rejects absolute/protocol-relative/backslash targets | None identified |
| Account enumeration | Registration reveals existing email | Login is generic; registration returns `409` | L-07 accepted |
| Invitation abuse | Attacker registers the invited email | Token is 192-bit random, single-use, 7-day expiry, email-matched | No email verification (L-12); token is the real bearer secret |
| Notification leak | User guesses another notification id | Query filtered by authenticated user id | None identified |
| Webhook forgery | Attacker posts a fake PR event | HMAC-SHA256, constant-time comparison, secret required | Secret compromise allows task completion |
| Webhook replay | Attacker resends a captured delivery | Unique delivery id; processed/ignored duplicates return `DUPLICATE` | A modified body needs a new valid signature |
| Webhook flooding | Huge or many payloads | 1 MB application limit; Tomcat limits; rate limiting not applied to webhooks | A public endpoint can still consume CPU/DB; use a proxy/WAF |
| GitHub token theft | Token leaked to browser/logs | Backend-only header; never returned; no logging of headers | Host compromise can read the process environment |
| Demo credential exposure | Public instance seeds known owner | Opt-in seed, localhost guard, warning, clear labels | Explicit remote opt-in remains risky |
| Database over-privilege | App compromise or SQL injection | Separate migration account supported; least-privilege SQL provided | Existing local DB still `db_owner` until applied |
| Log injection | `X-Request-Id` contains separators | Validated `[A-Za-z0-9._-]{1,64}`, otherwise UUID | Other free-text fields are logged only as structured messages |
| Error leakage | Stack trace or SQL reaches browser | Global handler returns generic messages; no stack traces; webhook error sanitised | Server logs intentionally keep detail |
| Supply chain | Malicious npm/Maven/action | Lockfiles, `npm ci`, `npm audit`, Dependabot, read-only CI token | Actions are tag-pinned (L-13); no Maven CVE scan yet |
| Resource exhaustion | Many SSE connections or large pages | Page size capped at 100; session cap 20; SSE 30-minute timeout | SSE connections per user are not hard-capped |
| Backup/data leak | `.env` or DB backup committed | `.gitignore` covers env, keys, certs, backups and logs; history scanned | Operator must still avoid copying files outside the repo |

## Security assumptions

- HTTPS terminates at a trusted reverse proxy in production; the proxy sets
  `X-Forwarded-Proto` and DevFlow is configured with
  `FORWARD_HEADERS_STRATEGY=framework`.
- The database is not exposed to the public internet.
- The GitHub token is fine-grained and limited to the intended repositories.
- The webhook secret is shared only with GitHub and the backend environment.
- The operator does not enable `ALLOW_REMOTE_DEMO_SEED` on a real deployment.
- The frontend host sends a CSP/HSTS appropriate to its asset graph.
- The workspace owner is trusted for that workspace; there is no protection
  against a malicious owner exporting their own data.

## Out of scope

- Denial-of-service testing or volumetric attacks.
- Vulnerabilities in GitHub, SQL Server, the operating system, the browser or
  third-party hosting.
- Physical access and endpoint compromise.
- Social engineering.
- A full OWASP Dependency-Check/NVD run and independent penetration testing.
- Multi-tenant infrastructure isolation: DevFlow is a logical multi-tenant
  application, not a hard multi-tenant SaaS platform.

## Review triggers

Revisit this model when adding: file uploads, email delivery, password reset,
OAuth/GitHub App installation, WebSockets, rich text/markdown, public sharing
links, background workers, a second application node, or any new endpoint that
takes a workspace/project/task id.
