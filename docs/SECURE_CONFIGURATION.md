# DevFlow Secure Configuration

This guide describes a defensible local setup and a production-oriented
configuration. It assumes Windows for the local commands; the application
itself is portable.

## 1. Local development (convenience, not production)

The bundled `database/setup-sqlserver.ps1` enables TCP on port 1433, mixed-mode
authentication and creates `devflow_app` with `db_owner` so Flyway can create the
schema. That is convenient for a local fixture but is **not** least privilege.

Local checklist:

- Keep SQL Server bound to the local machine; do not open firewall port 1433 to
  the network.
- Keep `SESSION_COOKIE_SECURE=false` only because the local URL is HTTP.
- Leave `SPRINGDOC_ENABLED=true` if you want Swagger locally.
- Keep `SEED_DEMO_DATA` controlled by `scripts/start-backend.ps1`; the packaged
  default is `false`.
- Never copy `backend/.env` into a chat, issue, screenshot or commit.
- Run `scripts/check-environment.ps1` to verify the toolchain and connection
  without printing the password.

## 2. Least-privilege SQL Server

The application supports two logins:

| Purpose | Variable | Required permissions |
| --- | --- | --- |
| Runtime CRUD | `DB_USERNAME` / `DB_PASSWORD` | `db_datareader`, `db_datawriter` |
| Flyway migrations | `DB_MIGRATION_USERNAME` / `DB_MIGRATION_PASSWORD` | `db_owner` (or equivalent DDL) on `DevFlow` |

Steps:

1. Generate a strong migration password and keep it out of Git.
2. Edit `database/least-privilege.sql`, replacing
   `REPLACE_WITH_A_STRONG_MIGRATION_PASSWORD`.
3. Run it as a sysadmin:

   ```powershell
   sqlcmd -S ".\SQLEXPRESS" -E -C -d DevFlow -i database\least-privilege.sql
   ```

4. Add to `backend/.env` (never commit it):

   ```text
   DB_MIGRATION_USERNAME=devflow_migrator
   DB_MIGRATION_PASSWORD=<the-password-you-just-set>
   ```

5. Restart the backend and confirm Flyway validates and the app still reads and
   writes tasks.

The script creates `devflow_migrator`, removes `devflow_app` from `db_owner`, and
adds `devflow_app` to `db_datareader` and `db_datawriter`. If you use a
different runtime login name, adjust both the script and `.env`.

### Verify permissions

```sql
SELECT r.name AS role_name
FROM sys.database_role_members m
JOIN sys.database_principals r ON r.principal_id = m.role_principal_id
JOIN sys.database_principals u ON u.principal_id = m.member_principal_id
WHERE u.name = 'devflow_app';
```

You want `db_datareader` and `db_datawriter`, not `db_owner`.

## 3. Environment variables

Start from `.env.example`; copy only the values you need into `backend/.env`.

### Required secrets

```text
DB_PASSWORD=<strong-local-password>
DB_MIGRATION_PASSWORD=<strong-migration-password>   # optional
GITHUB_TOKEN=<fine-grained-token>                   # only for live mode
GITHUB_WEBHOOK_SECRET=<random-webhook-secret>       # only for live webhooks
```

Generate a webhook secret with a password manager or:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

### Non-secret production settings

```text
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=false
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_SAME_SITE=lax
SESSION_TIMEOUT=8h
FORWARD_HEADERS_STRATEGY=framework
CORS_ALLOWED_ORIGINS=https://app.example.com
APP_PUBLIC_BASE_URL=https://api.example.com
APP_FRONTEND_BASE_URL=https://app.example.com
SPRINGDOC_ENABLED=false
SEED_DEMO_DATA=false
ALLOW_REMOTE_DEMO_SEED=false
LOGIN_RATE_LIMIT_PER_MINUTE=10
```

`CORS_ALLOWED_ORIGINS` is a comma-separated allow-list. It must contain explicit
`http`/`https` origins; the application refuses to start with `*` or an empty
list because credentials are enabled.

## 4. HTTPS and reverse proxy

Terminate TLS at a proxy you control (nginx, Caddy, IIS, a cloud load balancer).
Forward the original scheme and client address correctly, and only trust
forwarded headers from that proxy.

Example nginx location for the API:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $remote_addr;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer" always;
}
```

Then set `FORWARD_HEADERS_STRATEGY=framework` and
`SESSION_COOKIE_SECURE=true`. Do **not** set `framework` when clients can reach
the backend directly and spoof `X-Forwarded-*`.

Example static-host CSP for the SPA (tune to the actual asset graph; Vite
development needs a looser policy because of HMR):

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://api.example.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
```

If the SPA and API share an origin through the proxy, `connect-src 'self'` is
enough. `style-src 'unsafe-inline'` is present because some component styles are
inline; remove it only after verifying the build.

## 5. GitHub integration

- Use a **fine-grained token** limited to the repositories you connect.
- Minimum permissions: repository metadata read, pull requests read, webhook
  administration if DevFlow registers hooks.
- Set `GITHUB_MODE=live` explicitly. A token alone does not enable live calls.
- Set `GITHUB_WEBHOOK_SECRET`; the webhook endpoint fails closed without it.
- Expose only `https://<public-host>/api/webhooks/github` through the tunnel or
  proxy. GitHub cannot reach `localhost`.
- Register only the `pull_request` event unless you extend the processor.
- Rotate the token and webhook secret if either is exposed. Delete and recreate
  the hook after rotating the secret.
- Keep demo mode (`GITHUB_MODE=demo`) for the fixture dataset; the UI marks
  those repositories and events as demo/simulated.

## 6. Demo data

- `SEED_DEMO_DATA` is opt-in. The packaged jar defaults to `false`; the local
  launcher enables it for convenience.
- `ALLOW_REMOTE_DEMO_SEED` must remain `false` for any host that is not your
  machine. The seeder refuses to run outside localhost otherwise.
- If you deliberately host a public demo, set strong unique passwords for every
  seeded account, remove or regenerate the known invitation token, and make it
  clear that the data is synthetic.
- The login screen displays `Demo!Pass2026`. Treat that as a fixture, not a
  production credential.

## 7. Logging and privacy

- Application logs include request IDs, endpoint paths, event types and error
  detail. They do not include passwords, session IDs or GitHub tokens.
- Audit rows store the actor, event, IP address and user agent, and are visible
  only to workspace owners through `/api/workspaces/{id}/audit-logs`.
- Set a retention policy for audit/activity/webhook rows in a real deployment.
  Webhook payloads can contain repository metadata and PR text.
- Do not enable SQL logging with parameter values in production.

## 8. Secrets management and rotation

- Prefer the OS key store or a secret manager over a plain `.env` for anything
  beyond local development.
- Rotate `DB_PASSWORD`, `DB_MIGRATION_PASSWORD`, `GITHUB_TOKEN` and
  `GITHUB_WEBHOOK_SECRET` on a schedule and immediately after suspected
  exposure.
- If a secret was committed, rotate it first. Deleting the file in a new commit
  does not remove it from Git history; history rewriting requires owner approval
  and coordination with every clone.
- Back up `.env` only to an encrypted, access-controlled location.

## 9. Verification commands

```powershell
# Environment and database connectivity (does not print the password)
.\scripts\check-environment.ps1

# Backend tests (H2; no SQL Server required)
.\scripts\test-backend.ps1

# Frontend type-check, tests and production build
.\scripts\test-frontend.ps1
.\scripts\build-all.ps1

# Confirm no tracked env/secret files
git ls-files | Select-String -Pattern '\.env$|\.pem$|\.key$|\.pfx$|\.jks$'

# Confirm the working tree is clean before publishing
git status --short
```

## 10. Production checklist

- [ ] `SESSION_COOKIE_SECURE=true` and HTTPS-only access.
- [ ] `FORWARD_HEADERS_STRATEGY=framework` only behind a trusted proxy.
- [ ] `CORS_ALLOWED_ORIGINS` is the exact HTTPS frontend origin.
- [ ] `SPRINGDOC_ENABLED=false`; actuator exposes health only.
- [ ] `SEED_DEMO_DATA=false` and `ALLOW_REMOTE_DEMO_SEED=false`.
- [ ] Runtime database login is not `db_owner`; migration login is separate.
- [ ] `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false` with a valid cert.
- [ ] `GITHUB_TOKEN` is fine-grained and `GITHUB_WEBHOOK_SECRET` is set.
- [ ] Frontend host sends CSP/HSTS; API is only reachable through the proxy.
- [ ] Logs and audit retention are configured; no secrets in logs.
- [ ] Backups are encrypted and restore-tested.
- [ ] Dependabot/security advisories and `npm audit`/Maven scanning are in CI.
- [ ] Incident contacts and a credential-rotation runbook exist.
