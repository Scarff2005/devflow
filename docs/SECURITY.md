# DevFlow Security

This document describes the security model that is actually implemented in this
repository. It is a learning-grade application, not a certified product. The
audit that produced this document is in [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md);
the threat model is in [`THREAT_MODEL.md`](THREAT_MODEL.md).

> **Demo warning.** The seeded workspace, demo accounts and the password
> `Demo!Pass2026` are fixtures. They must never be used for a deployment that is
> reachable by anyone else. Demo seeding is opt-in and is blocked outside
> localhost unless `ALLOW_REMOTE_DEMO_SEED=true` is set deliberately.

## Supported authentication model

- **Server-side HTTP sessions**, not JWTs. The session cookie is
  `DEVFLOW_SESSION`, `HttpOnly`, `SameSite=Lax`, and `Secure` when
  `SESSION_COOKIE_SECURE=true`.
- The session identifier is rotated on login and registration
  (`changeSessionId`), which mitigates session fixation.
- Logout invalidates the server session and clears the session and CSRF cookies.
- A password change expires **every** registered session for that account. The
  UI signs the user out and asks them to authenticate again.
- At most 20 concurrent sessions per account are registered; older sessions are
  expired by Spring Security's concurrent-session filter.
- Authentication state is never stored in `localStorage` or `sessionStorage`.
  The SPA asks the server (`GET /api/auth/me`) who is signed in.
- There is no password-reset email flow, MFA or account lockout in this build.
  Those are documented production gaps, not hidden behaviour.

## Passwords

- Hashed with **BCrypt cost 12** (`BCryptPasswordEncoder(12)`).
- The hash column is `users.password_hash`; no API response includes it.
- Minimum policy: 10–72 characters, upper and lower case, a digit, a symbol,
  no whitespace, and not containing the email local part.
- Login failures return the same message for an unknown email and a wrong
  password. `DaoAuthenticationProvider` is configured to hide user-not-found
  exceptions.
- The login and registration endpoints share a per-IP fixed-window limiter
  (default 10 requests/minute). This is a speed bump, not a substitute for
  account lockout or MFA.
- Passwords are never logged. Audit rows record the event and the attempted
  email, not the password.

## Permission model

Roles are contextual to a workspace:

| Role | Typical permissions |
| --- | --- |
| `WORKSPACE_OWNER` | Workspace settings, members, roles, invitations, audit log, all manager actions |
| `PROJECT_MANAGER` | Create/update projects, sprints, labels and project membership; archive/delete tasks; assign work |
| `DEVELOPER` | Read workspace projects, create/edit tasks, move task status, comment, link branches/PRs |

Every workspace-scoped request goes through `AccessService`. It resolves the
caller's membership from the database and then scopes the requested project,
task, repository, sprint or notification to that workspace. A non-member gets
`404` rather than a hint that the object exists. Child records are never fetched
by ID alone.

Frontend hiding is not a security control. The backend independently checks
roles and ownership. The integration tests exercise cross-workspace reads,
developer-to-owner actions, notification ownership and direct API calls.

## Environment variables and secrets

All secrets are supplied by the process environment. `backend/.env` is loaded by
`scripts/start-backend.ps1` and is ignored by Git. `.env.example` contains only
placeholders.

| Variable | Secret? | Notes |
| --- | --- | --- |
| `DB_PASSWORD` | Yes | Runtime database password |
| `DB_MIGRATION_PASSWORD` | Yes | Optional Flyway DDL account |
| `GITHUB_TOKEN` | Yes | Backend only; never returned to the browser |
| `GITHUB_WEBHOOK_SECRET` | Yes | HMAC key for inbound webhooks |
| `SESSION_COOKIE_SECURE` | No | Must be `true` behind HTTPS |
| `CORS_ALLOWED_ORIGINS` | No | Explicit origins; wildcards are rejected |
| `SEED_DEMO_DATA` | No | Opt-in; local launcher enables it |
| `ALLOW_REMOTE_DEMO_SEED` | No | Must stay `false` for anything public |
| `SPRINGDOC_ENABLED` | No | Set `false` in public deployments |

Never put a secret in a `VITE_*` variable. Vite exposes those values to every
browser that loads the SPA.

If a real credential is ever committed, deleting the file in a later commit is
not enough: the value remains in Git history. Revoke/rotate the credential
first, then decide whether history rewriting is necessary. This repository's
history was scanned and contained no real secret at the time of the audit.

## CSRF and CORS

- CSRF protection is enabled for all state-changing browser endpoints. The SPA
  reads the non-HttpOnly `XSRF-TOKEN` cookie and sends `X-XSRF-TOKEN`.
- The only CSRF exemption is `POST /api/webhooks/github`, which is protected by
  GitHub's HMAC-SHA256 signature instead.
- CORS allows only explicit origins from `CORS_ALLOWED_ORIGINS`, only the
  methods the API uses, only `Accept`, `Content-Type`, `X-XSRF-TOKEN` and
  `X-Request-Id`, and credentials are enabled. `*` is rejected at startup.
- API responses carry `Content-Security-Policy`, `X-Content-Type-Options`,
  `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and
  `Cache-Control: no-store`. HSTS is added when the request is HTTPS.
- The frontend host is responsible for its own CSP/HSTS headers; see
  [`SECURE_CONFIGURATION.md`](SECURE_CONFIGURATION.md).

## GitHub integration security

- Demo mode is explicit (`GITHUB_MODE=demo`) and labelled in the UI. Demo
  repositories and simulated deliveries are marked as such in API responses and
  screens.
- Live mode requires both `GITHUB_MODE=live` and a non-blank `GITHUB_TOKEN`.
- The token is sent only in the backend `Authorization` header. It is never
  returned by an API, rendered in the SPA, or written to logs.
- Inbound webhooks verify `X-Hub-Signature-256` over the exact request body with
  HMAC-SHA256 and `MessageDigest.isEqual` (constant-time comparison).
- A missing signature, unknown secret, malformed hex or missing delivery ID is
  rejected. Delivery IDs are unique and already-processed deliveries return
  `DUPLICATE`.
- Payloads over 1,000,000 characters are rejected. Raw exception text is not
  stored in the member-visible webhook event; the server log keeps the detail.
- The webhook endpoint requires `GITHUB_WEBHOOK_SECRET`. If it is not
  configured, the endpoint fails closed.
- Live GitHub has not been exercised end-to-end in this environment because no
  token or public tunnel is configured. Only demo delivery processing and the
  signature unit tests have been run.

## Secure local setup

1. Run `database/setup-sqlserver.ps1` once. It enables local TCP, mixed-mode auth
   and creates `devflow_app`. That convenience path grants `db_owner` so Flyway
   can migrate.
2. For least privilege, follow
   [`SECURE_CONFIGURATION.md`](SECURE_CONFIGURATION.md) and run
   `database/least-privilege.sql` with a strong migration password. Then set
   `DB_MIGRATION_USERNAME=devflow_migrator` and `DB_MIGRATION_PASSWORD` in
   `backend/.env`.
3. Keep `SESSION_COOKIE_SECURE=false` only for `http://localhost`. Set it to
   `true` behind HTTPS, and set `FORWARD_HEADERS_STRATEGY=framework` only behind
   a trusted proxy.
4. Leave `SEED_DEMO_DATA=false` for a packaged jar. `scripts/start-backend.ps1`
   turns it on for the local fixture unless `backend/.env` says otherwise.
5. Set `SPRINGDOC_ENABLED=false` for a public deployment.
6. Keep `backend/.env` out of Git. `.gitignore` covers it and common key,
   certificate and database-backup extensions.

## Reporting a vulnerability

Do not open a public issue with exploit details. Once the repository has a
public home, use a private GitHub security advisory or contact the maintainer
privately. Include the affected version/commit, reproduction steps, impact and
any suggested fix. Please do not test against systems you do not own or have
permission to test, and do not run denial-of-service tests.

This project has not been independently penetration-tested or certified. The
audit in this repository is a source/configuration review plus automated tests.
