# DevFlow Security Audit

- **Audit date:** 2026-12-01
- **Scope:** the local DevFlow repository at `C:\Users\sibus\Desktop\devflow`
- **Commit at start:** `6ba533f` (`main`)
- **Audit branch:** `security/audit-hardening`
- **Checkpoint tag:** `pre-security-audit-2026-12-01`
- **Publication status:** public source repository at
  https://github.com/Scarff2005/devflow, pushed 2026-12-01 after explicit owner
  approval. No deployed instance is provided.

This was a source, configuration and Git-history review plus automated tests. It
was **not** an independent penetration test or a certification. No denial-of-
service testing was performed and no destructive database operation was run.
Live GitHub mode could not be exercised end-to-end because no token or public
tunnel is configured.

## Executive summary

No **Critical** finding was identified. One **High** finding was found and fixed:
the demo dataset, including a known workspace-owner password, was seeded by
default in any environment where the database was empty. A packaged deployment
with the old default could therefore start with a publicly known owner account.

Four **Medium** findings were recorded. Two were fixed (missing security headers,
password changes leaving old sessions valid). One is partially mitigated (the
local database login still has `db_owner`; a separate migration account is now
supported and documented). One is an accepted limitation (no account lockout or
distributed credential-stuffing protection beyond the per-IP limiter).

Thirteen **Low** and four **Informational** findings cover deployment
configuration, enumeration, UI fixtures, supply-chain hardening and defence in
depth. The open items are documented rather than hidden.

**Publication decision: READY WITH ACCEPTED RISKS.** There is no known
unresolved Critical or High finding, the build and tests pass, and secrets are
not present in the working tree or Git history. The owner accepted the open
Medium/Low items below on 2026-12-01. The owner separately approved publishing
the source to a public GitHub repository on 2026-12-01. No live instance was
deployed.

## Findings summary

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| H-01 | High | Known demo owner credentials seeded by default | Fixed |
| M-01 | Medium | Runtime SQL login has `db_owner` | Partially fixed / accepted locally |
| M-02 | Medium | Missing CSP and defence-in-depth headers | Fixed |
| M-03 | Medium | Password change did not revoke other sessions | Fixed |
| M-04 | Medium | No account lockout or distributed brute-force protection | Open / accepted |
| L-01 | Low | Swagger/OpenAPI and actuator info publicly reachable | Fixed / configurable |
| L-02 | Low | CORS allowed every request header | Fixed |
| L-03 | Low | Raw webhook exception text exposed to workspace members | Fixed |
| L-04 | Low | Webhook body had no application-level size limit | Fixed |
| L-05 | Low | Client-supplied `X-Request-Id` accepted without validation | Fixed |
| L-06 | Low | Archived/completed projects still accepted task/sprint mutations | Fixed |
| L-07 | Low | Registration reveals an existing email with `409` | Open / accepted |
| L-08 | Low | Demo credentials displayed on the login screen | Open / accepted, labelled |
| L-09 | Low | SQL Server certificate validation disabled by default | Fixed / configurable |
| L-10 | Low | `SESSION_COOKIE_SECURE=false` default | Documented, startup warning |
| L-11 | Low | Frontend host headers are not set by the app | Partially fixed / documented |
| L-12 | Low | No email verification before invitation acceptance | Open / accepted |
| L-13 | Low | GitHub Actions pinned to tags, not commit SHAs | Open / accepted, Dependabot added |
| I-01 | Informational | No MFA or password-reset flow | Documented |
| I-02 | Informational | Maven CVE scan not run; npm audit clean | Documented |
| I-03 | Informational | No file-upload feature to audit | N/A |
| I-04 | Informational | Rate limiter is per-IP, in-memory and proxy-unaware | Documented |

Totals: **1 High, 4 Medium, 13 Low, 4 Informational (22 findings)**.
**10 fixed, 2 partially fixed, 6 open/accepted, 4 informational.**

---

## H-01 — Known demo owner credentials seeded by default

**Severity:** High (deployment risk)
**Affected files:** `backend/src/main/resources/application.yml`,
`backend/src/main/java/com/devflow/config/DemoDataSeeder.java`,
`scripts/start-backend.ps1`, `README.md`
**Status:** Fixed

### Description

`devflow.seed-demo` defaulted to `true`, and `DemoDataSeeder` used
`matchIfMissing = true`. On an empty database, any deployed instance could seed
`owner@devflow.local` with the documented fixture password `Demo!Pass2026`. The
seeder also created a known invitation token. Anyone who could reach that
instance could sign in as the workspace owner.

### Exploitation conditions

Network access to a fresh DevFlow instance whose database had no users and whose
`SEED_DEMO_DATA` setting was not explicitly disabled. This is exactly what can
happen if someone runs the packaged jar or a container from this repository
without reading the deployment notes.

### Remediation

- The packaged default is now `SEED_DEMO_DATA=false`.
- `DemoDataSeeder` requires the property explicitly and uses
  `matchIfMissing = false`.
- The local launcher (`scripts/start-backend.ps1`) enables the seed for local
  development only, unless `backend/.env` overrides it.
- The seeder refuses to run when `APP_PUBLIC_BASE_URL` is not a loopback host
  unless `ALLOW_REMOTE_DEMO_SEED=true` is set deliberately.
- A non-local opt-in logs a prominent warning and labels the dataset as demo.

### Verification

- Code/configuration review.
- The local demo still seeds through the launcher.
- Integration tests use `SEED_DEMO_DATA=false` and never seed users.
- The demo mode is labelled in the UI (`DEMO REPOSITORY`, simulated delivery
  rows) and in the README.

### Residual risk

If an operator explicitly sets `ALLOW_REMOTE_DEMO_SEED=true`, the known demo
password and known invitation token are still present. This is intentional for a
hosted demonstration but is not a production configuration. Change the demo
passwords or do not enable it.

---

## M-01 — Runtime SQL login has `db_owner`

**Severity:** Medium
**Affected files:** `database/setup-sqlserver.ps1`,
`database/least-privilege.sql`, `backend/src/main/resources/application.yml`
**Status:** Partially fixed; accepted for the existing local database

### Description

The convenience setup script grants `db_owner` on `DevFlow` and `DevFlowTest` to
`devflow_app`. Flyway needs DDL rights, but the runtime application does not.
An SQL-injection or application-compromise scenario would inherit ownership
rights over the database instead of only data read/write.

### Remediation

- Flyway can now use a separate migration account:
  `DB_MIGRATION_USERNAME` / `DB_MIGRATION_PASSWORD`, falling back to the normal
  credentials when unset (`FlywayConfig`, `application.yml`).
- `database/least-privilege.sql` creates `devflow_migrator` with `db_owner`,
  removes `db_owner` from `devflow_app`, and grants only `db_datareader` and
  `db_datawriter` to the runtime login.
- `docs/SECURE_CONFIGURATION.md` documents the exact procedure.

### Verification

- Configuration compiles and the application starts with the normal datasource.
- The existing local `DevFlow` database was **not** modified during this audit;
  changing database permissions requires the owner's approval. Therefore the
  local login remains `db_owner` until the documented script is run.

### Residual risk

An operator who does not run the optional script keeps `db_owner`. This is a
local-development convenience, not a production posture.

---

## M-02 — Missing CSP and defence-in-depth headers

**Severity:** Medium
**Affected files:** `backend/src/main/java/com/devflow/security/SecurityHeadersFilter.java`,
`backend/src/main/java/com/devflow/config/SecurityConfig.java`
**Status:** Fixed

### Description

Spring Security supplied some defaults, but there was no explicit CSP,
`Referrer-Policy`, `Permissions-Policy` or consistent no-store policy for API
responses. This weakens defence in depth if an XSS or framing issue appears.

### Remediation

- Added an early filter that sets CSP, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`, `X-Permitted-Cross-Domain-Policies`,
  `Cache-Control: no-store` for `/api/**`, and HSTS on HTTPS requests.
- Spring Security now explicitly configures frame denial, no-referrer and
  permissions policy, plus HSTS.
- Swagger UI is excluded from the strict API CSP because it needs its bundled
  scripts and styles.

### Verification

`SecurityHardeningIntegrationTest.apiResponsesCarryDefenceInDepthHeaders`
passes and asserts the actual response headers.

### Residual risk

The SPA is normally served by Vite or a separate static host. That host must
send its own CSP/HSTS; see `SECURE_CONFIGURATION.md`. A strict CSP for the SPA
was not added because it would break Vite's development HMR and needs to be
tuned at the hosting layer.

---

## M-03 — Password change did not revoke other sessions

**Severity:** Medium
**Affected files:** `backend/src/main/java/com/devflow/service/AuthService.java`,
`backend/src/main/java/com/devflow/security/AppUserPrincipal.java`,
`backend/src/main/java/com/devflow/config/SecurityConfig.java`,
`frontend/src/pages/ProfilePage.tsx`
**Status:** Fixed

### Description

Changing a password updated the hash but left existing session cookies valid
until expiry (up to eight hours). A stolen session therefore survived a
credential reset.

### Remediation

- Added a `SessionRegistry` and `HttpSessionEventPublisher`.
- Sessions are registered after login/registration and removed on logout.
- `changePassword` expires every registered session for the account.
- The SPA signs out and redirects to the login screen after a successful change.
- A hard cap of 20 concurrent sessions per account is registered.

### Verification

`SecurityHardeningIntegrationTest.passwordChangeInvalidatesTheExistingSession`
logs in, changes the password, then confirms the same session receives `401`.
The full authentication test suite also passes.

### Residual risk

Expiry is in-memory, like the sessions themselves. A future clustered deployment
must use a shared session store (Spring Session/Redis) for this to work across
nodes.

---

## M-04 — No account lockout or distributed brute-force protection

**Severity:** Medium (accepted)
**Affected files:** `backend/src/main/java/com/devflow/security/LoginRateLimitFilter.java`
**Status:** Open / accepted

### Description

Login and registration are limited to a fixed number of requests per minute per
IP address. An attacker using many source addresses can still attempt credentials
against one account. There is no account lockout, progressive delay, MFA or
breached-password check.

### Why it remains open

Adding account lockout or MFA would change the product's authentication model
and is outside a pre-publication source audit. The in-memory limiter is
documented as a speed bump, not a complete defence.

### Recommendation before any public deployment

Put the API behind a WAF or reverse proxy with a shared rate limit, add
per-account progressive delays and MFA for owners, and monitor failed-login
audit events. A clustered deployment must replace the in-memory map with a
shared counter.

---

## L-01 — Swagger/OpenAPI and actuator info publicly reachable

**Severity:** Low
**Affected files:** `SecurityConfig.java`, `application.yml`
**Status:** Fixed / configurable

`/v3/api-docs`, `/swagger-ui/**` and `/actuator/info` were permit-all. The info
endpoint was removed from the exposure list and `/actuator/info` is no longer
permit-all. Swagger remains convenient locally but can be disabled with
`SPRINGDOC_ENABLED=false`. A startup warning is emitted when it is enabled on a
non-local base URL.

## L-02 — CORS allowed every request header

**Severity:** Low
**Affected files:** `SecurityConfig.java`
**Status:** Fixed

`allowedHeaders("*")` was replaced with the actual headers the SPA uses:
`Accept`, `Content-Type`, `X-XSRF-TOKEN`, `X-Request-Id`. Wildcard origins were
already rejected; the configuration now fails startup if an origin contains
`*`, is blank or the list is empty. A CORS integration test asserts the allowed
and rejected cases.

## L-03 — Raw webhook exception text exposed to workspace members

**Severity:** Low
**Affected files:** `GithubWebhookProcessor.java`
**Status:** Fixed

Processing failures stored `ex.getMessage()` in `webhook_events.error_message`,
which is returned by the repository detail API. That could reveal SQL, file paths
or library internals. The persisted message is now generic and the delivery ID
correlates to the detailed server log.

## L-04 — Webhook body had no application-level size limit

**Severity:** Low
**Affected files:** `GithubWebhookService.java`
**Status:** Fixed

The endpoint now rejects payloads over 1,000,000 characters and delivery IDs
over 80 characters. Tomcat's request limits remain the outer bound.

## L-05 — Client-supplied `X-Request-Id` accepted without validation

**Severity:** Low
**Affected files:** `RequestIdFilter.java`
**Status:** Fixed

An arbitrary header value could reach logs and response headers. Values must now
match `[A-Za-z0-9._-]{1,64}`; anything else is replaced with a UUID. A test
asserts that an invalid value is not reflected.

## L-06 — Archived/completed projects still accepted task/sprint mutations

**Severity:** Low
**Affected files:** `TaskService.java`, `SprintService.java`,
`GithubService.java`
**Status:** Fixed

Task edit/status/comment operations, sprint changes and repository connection
now reject archived or completed projects. Archive/restore and delete remain
available to managers for cleanup. An integration test confirms an archived task
cannot change status.

## L-07 — Registration reveals an existing email

**Severity:** Low
**Affected files:** `AuthService.java`
**Status:** Open / accepted

`POST /api/auth/register` returns `409` when the email already exists. This is a
common UX trade-off and enables account enumeration. Login itself is generic.
Changing registration to a generic response would require an email-verification
flow, which this build does not have.

## L-08 — Demo credentials displayed on the login screen

**Severity:** Low
**Affected files:** `frontend/src/pages/LoginPage.tsx`
**Status:** Open / accepted, clearly labelled

The login page shows the seeded demo account and a "Fill credentials" button.
This is intentional for the local demo and is labelled "Local development data
only." It is only useful when demo seeding is enabled, which is now blocked
outside localhost by default. Do not deploy the demo build as a real product.

## L-09 — SQL Server certificate validation disabled by default

**Severity:** Low
**Affected files:** `application.yml`, `.env.example`
**Status:** Fixed / configurable

The JDBC URL now uses `${DB_ENCRYPT:true}` and
`${DB_TRUST_SERVER_CERTIFICATE:true}`. The local convenience default remains
`true` for a self-signed SQL Server Express certificate; production must set it
to `false` and use a trusted certificate.

## L-10 — `SESSION_COOKIE_SECURE=false` default

**Severity:** Low
**Affected files:** `application.yml`, `.env.example`,
`SecurityStartupChecks.java`
**Status:** Documented, startup warning

Local HTTP development needs `false`. A startup warning is logged when
`APP_PUBLIC_BASE_URL` is HTTPS but the cookie is not secure. Production must set
`SESSION_COOKIE_SECURE=true`.

## L-11 — Frontend host headers are not set by the app

**Severity:** Low
**Affected files:** `frontend/index.html`, deployment documentation
**Status:** Partially fixed / documented

The backend now sends API security headers, but the SPA is served separately in
development and can be served by any static host in production. `SECURE_CONFIGURATION.md`
provides a reverse-proxy example with CSP/HSTS. A strict CSP cannot be baked into
the Vite HTML without breaking development HMR and should be owned by the host.

## L-12 — No email verification before invitation acceptance

**Severity:** Low
**Affected files:** `AuthService.java`, `InvitationService.java`
**Status:** Open / accepted

Registration does not prove ownership of the email address. Invitations are
single-use, expiring, random-token bearer links tied to the email string, so the
token remains the primary secret. A public deployment should add email
verification and deliver invitations by email rather than treating the email
string as proof of identity.

## L-13 — GitHub Actions pinned to tags, not commit SHAs

**Severity:** Low
**Affected files:** `.github/workflows/*.yml`
**Status:** Open / accepted; Dependabot added

`actions/checkout@v4` and `actions/setup-java@v4` are tag references. A
compromised action tag is a supply-chain risk. Dependabot now watches Maven, npm
and GitHub Actions. Pinning to full SHAs is recommended before a high-assurance
release; it was not done here to keep the learning workflow readable.

## I-01 — No MFA or password-reset flow

Informational. The build has no email infrastructure. A production deployment
must add MFA for privileged roles and a single-use, expiring password-reset flow.
The absence is documented in `AUTHENTICATION.md` and the README limitations.

## I-02 — Dependency scanning

`npm audit` reported **0 vulnerabilities** for production and development
dependencies. Maven dependencies were resolved and inspected: Spring Boot
3.5.16, Spring Framework 6.2.19, Tomcat 10.1.55, Hibernate 6.6.53.Final, Jackson
2.21.4, Flyway 11.13.2, mssql-jdbc 13.6.3 and springdoc 2.8.17. An OWASP
Dependency-Check/NVD scan was **not** run: it needs a large NVD feed download
and normally an NVD API key, and the audit rules prohibit uploading project
files to external scanners without approval. Run it in CI with a key before a
production release. No known vulnerability is claimed to be absent beyond the
npm result.

## I-03 — File uploads

The application has no attachment or file-upload feature, so there was no upload
surface to test. Multipart limits are still configured (5 MB) as a default.

## I-04 — Rate limiter is per-IP, in-memory and proxy-unaware

Informational. `request.getRemoteAddr()` is the direct peer. Behind a reverse
proxy all users can share one bucket, and the map is per node. `AUTHENTICATION.md`
documents the limitation and the recommended shared-store replacement.

---

## Authentication audit results

| Check | Result |
| --- | --- |
| Password hashing | BCrypt cost 12; no plaintext storage |
| Password in logs/responses | Not found |
| Login error uniformity | Generic `INVALID_CREDENTIALS`; hidden user-not-found |
| Session fixation | Session ID rotated on login/registration |
| Session cookie | `HttpOnly`, `SameSite=Lax`, `Secure` configurable |
| Logout invalidation | Session invalidated; registry and cookies cleared |
| Session expiry | 8h default, configurable |
| CSRF | Enabled; only the HMAC-signed webhook is exempt |
| Rate limiting | Login and registration per-IP limiter |
| Password change | Requires current password; expires all sessions |
| Password reset / MFA | Not implemented; documented |
| Token storage | No JWT; no browser storage of credentials |

## Authorisation audit results

| Scenario | Result |
| --- | --- |
| Cross-workspace read by ID | `404` (no existence disclosure) |
| Cross-workspace project/task mutation | `404` |
| Developer performing owner actions | `403` |
| Developer changing roles | `403` |
| Reading another user's notification | `404` |
| Modifying another user's comment | `403` (author check) |
| Manager-only archive/delete/invite/audit | Enforced in services |
| Direct API bypass of hidden UI | Backend checks; covered by integration tests |
| Mass assignment | Explicit request DTOs; no entity binding |
| Notification/SSE isolation | Queries scoped by authenticated user id |

## Database audit results

- JPA/Criteria queries are parameterised; no string-concatenated SQL or native
  queries were found.
- Sort fields are allow-listed by `PageRequestFactory`; page size is capped at
  100.
- Foreign keys, unique constraints, check constraints and indexes are present in
  `V1__initial_schema.sql`.
- Timestamps are `DATETIMEOFFSET(6)`; IDs are `BIGINT IDENTITY`.
- Seed data is synthetic (`@devflow.local`, `@example.com`), not real personal
  data.
- The application login still has `db_owner` locally; the separate migration
  account path and least-privilege SQL are documented but were not applied
  without owner approval.
- `trustServerCertificate=true` remains the local default; it is configurable.

## Frontend audit results

- React escapes task titles, descriptions and comments; no
  `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` was found.
- No token, password or session identifier is written to `localStorage` or
  `sessionStorage`; only the last workspace slug is stored.
- Route guards are convenience only; backend authorisation is authoritative.
- External GitHub links use `target="_blank"` with `rel="noreferrer"`.
- Login redirects now pass through `safeNextPath`, which rejects absolute,
  protocol-relative, backslash and control-character targets. Tests cover this.
- API errors come from the server's stable JSON error shape and do not expose
  stack traces.
- `npm audit` is clean. Vite variables contain no secrets.
- The frontend host must supply CSP/HSTS; see `SECURE_CONFIGURATION.md`.

## GitHub integration audit results

| Check | Result |
| --- | --- |
| Demo vs live distinction | Explicit mode; UI badges; simulated events marked |
| Token handling | Backend environment only; never returned or logged |
| Webhook HMAC | SHA-256 over body; constant-time comparison |
| Missing/invalid signature | Rejected with `401` |
| Duplicate delivery | Unique delivery id; `DUPLICATE` receipt |
| Event type validation | Only `pull_request` with known actions processed |
| Payload size | 1,000,000 character application limit |
| Error leakage | Generic persisted error; detail only in server log |
| Live mode end-to-end | Not executed; no token/public tunnel |
| Scope | Fine-grained token/repository permissions documented |

## Git history audit results

- All commits (8 at audit start) were inspected for `.env`, key, token and
  password patterns.
- No real database password was found in the working tree or any commit.
- No GitHub token, private key, cloud key or webhook secret was found.
- The only credential-like strings are the documented synthetic demo password,
  the test webhook secret and the seeded demo invitation token.
- `backend/.env` is ignored and was never tracked.
- No history rewrite is required. After explicit owner approval the repository
  was pushed to https://github.com/Scarff2005/devflow on 2026-12-01; the
  published tree was re-checked and contains only `.env.example` placeholders and
  documented fixtures.

## Automated test results

Executed on 2026-12-01 with the repository's scripts:

```text
Backend:  29 tests, 0 failures, 0 errors, 0 skipped
Frontend: 18 tests in 5 files, 0 failures
```

The backend suite includes the pre-existing authentication, tenancy, workflow
and HMAC tests plus ten new hardening tests: headers, CORS, CSRF, oversized
input, request-ID sanitisation, role escalation, notification IDOR, archived-task
mutation, password-change session expiry, and raw-byte HMAC verification for
non-ASCII payloads.

The only test output warnings are Mockito's self-attach notice, the JDK dynamic
agent warning, and Maven's normal INFO logging. They are not failures.

## Build results

```text
Backend:  mvnw compile / test / package (Java 21) — see final command output
Frontend: tsc --noEmit / vite build — see final command output
```

The exact final results are reported in the audit completion message and in
`README.md`. A build is not claimed as passing unless the command was actually
executed in this environment.

## Outstanding risks and publication gate

**Open/accepted:**

- M-01 local `db_owner` remains until the operator applies the optional
  least-privilege SQL.
- M-04 no account lockout/MFA/distributed brute-force protection.
- L-07 account enumeration on registration.
- L-08 demo credentials are visible in the demo UI.
- L-10 secure-cookie default remains `false` for local HTTP.
- L-12 no email verification.
- L-13 Actions are tag-pinned.

**Not verified:**

- Live GitHub OAuth/App flow (no OAuth is implemented; the integration uses a
  token).
- Live GitHub webhook delivery through a public HTTPS tunnel.
- OWASP Dependency-Check/NVD scan.
- Independent penetration testing.

**Gate: READY WITH ACCEPTED RISKS.** The owner accepted M-01, M-04, L-07, L-08,
L-10, L-12 and L-13 on 2026-12-01, and separately approved publishing the source
to the public GitHub repository. The deployment configuration in
`SECURE_CONFIGURATION.md` still applies to any future running instance. No
deployment was performed; do not deploy without a separate review.
