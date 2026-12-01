# DevFlow Publication Checklist

This checklist is for publishing the **source repository**, not for deploying a
live service. It is deliberately conservative: do not push, create a public
repository, upload artifacts or deploy until the owner has reviewed the audit and
given explicit approval.

## A. Stop conditions

Stop and ask the owner if any of these is true:

- A real password, token, private key or webhook secret is found in the working
  tree, a commit, a screenshot, a log or a build artifact.
- The backend or frontend test suite fails.
- The production build fails.
- A Critical or High finding is unresolved.
- Live GitHub mode is claimed as tested when it was not.
- The owner has not accepted the open Medium/Low items in
  `docs/SECURITY_AUDIT.md`.

## B. Repository hygiene

- [ ] `git status --short` is clean (or only intentional, reviewed changes).
- [ ] `backend/.env` is not tracked.
- [ ] `.env`, `.env.*`, `backend/.env`, `frontend/.env.local`,
      `application-local.yml` and local logs are ignored.
- [ ] No `.pem`, `.key`, `.p12`, `.pfx`, `.jks`, `.keystore`, `.crt`, `.cer`
      files are tracked.
- [ ] No SQL Server backups (`.bak`, `.bacpac`, `.mdf`, `.ldf`, `.trn`) are
      tracked.
- [ ] No `target/`, `node_modules/`, `dist/`, `coverage/`, IDE personal folders
      or temporary files are tracked.
- [ ] `.env.example` contains placeholders only.
- [ ] `frontend/package-lock.json` and Maven wrapper files are still tracked.
- [ ] The README demo credentials are clearly labelled as local fixtures.
- [ ] Screenshots, if added, contain no real names, emails, tokens, console
      output or customer data.

Useful commands:

```powershell
git ls-files | Select-String -Pattern '\.env$|\.pem$|\.key$|\.pfx$|\.jks$|\.bak$|\.bacpac$'
git status --short
git log --all --oneline --name-only -- "*env*" "*.pem" "*.key" "*.pfx"
```

## C. Git history

- [ ] The history was scanned for the actual local database password and for
      common token/key patterns.
- [ ] No real secret was ever committed in the reviewed history.
- [ ] If a secret was committed, it has been revoked/rotated **before** any
      history decision.
- [ ] History rewriting has explicit owner approval and a recovery plan.
- [ ] No remote is configured or no push has been made without approval.

At audit time the repository had no remote and no secret was found in the eight
existing commits. Do not treat that as a permanent guarantee: re-run the scan
before publishing if new commits were added.

## D. Build and tests

- [ ] Backend: `.\scripts\test-backend.ps1` exits 0.
- [ ] Frontend: `.\scripts\test-frontend.ps1` exits 0.
- [ ] Frontend production build: `npm run build` exits 0.
- [ ] Backend package: `.\mvnw.cmd -B verify` exits 0.
- [ ] Or run `.\scripts\build-all.ps1` and confirm both artifacts exist.
- [ ] The reported test counts match the actual Surefire/Vitest output.
- [ ] No test was skipped or marked passing without being executed.

## E. Security review sign-off

- [ ] `docs/SECURITY_AUDIT.md` has been read.
- [ ] Critical findings: none unresolved.
- [ ] High findings: none unresolved.
- [x] Medium findings: owner has accepted M-01 (local `db_owner`) and M-04 (no
      lockout/MFA), or they have been remediated.
- [x] Low/informational items are understood; no item was silently dropped.
- [x] The "READY WITH ACCEPTED RISKS" decision is accepted explicitly by the
      owner, not assumed. Owner acceptance recorded 2026-12-01.

## F. Deployment configuration (if publishing a running instance)

- [ ] HTTPS only; `SESSION_COOKIE_SECURE=true`.
- [ ] `CORS_ALLOWED_ORIGINS` is an exact HTTPS origin, not `*`.
- [ ] `SPRINGDOC_ENABLED=false`.
- [ ] `SEED_DEMO_DATA=false`, `ALLOW_REMOTE_DEMO_SEED=false`.
- [ ] Runtime database login is not `db_owner`; migrations use a separate login.
- [ ] `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false` with a valid cert.
- [ ] GitHub token is fine-grained; webhook secret is random and stored securely.
- [ ] `APP_PUBLIC_BASE_URL` is the public HTTPS API URL.
- [ ] Frontend host sends CSP/HSTS; API is reachable only through the proxy.
- [ ] Logs, audit retention and backups are configured and access-controlled.

## G. GitHub repository settings (after owner approval)

- [ ] Create the repository as **private** first, even for a public release.
- [ ] Enable secret scanning and push protection.
- [ ] Enable Dependabot alerts and security updates.
- [ ] Require pull requests and passing CI for `main`.
- [ ] Restrict who can push to `main`.
- [ ] Add a `SECURITY.md` policy (this repository has one) and a private
      vulnerability-reporting channel.
- [ ] Review the GitHub Actions permissions; keep `contents: read` unless a
      workflow genuinely needs more.
- [ ] Pin third-party actions to commit SHAs for a high-assurance release
      (currently tag-pinned; see L-13).

## H. Publication and aftercare

- [ ] Owner gives explicit approval to push.
- [ ] Push the reviewed branch; do not force-push over the owner's work.
- [ ] Verify the public tree does not contain `.env` or generated artifacts.
- [ ] Watch Dependabot and security advisories.
- [ ] Rotate any credential that was ever exposed, even if the commit was
      removed.
- [ ] Keep a private incident note with the audit date, commit and any accepted
      risks.

## Sign-off

| Item | Value |
| --- | --- |
| Audit date | 2026-12-01 |
| Commit reviewed | `6ba533f` plus the `security/audit-hardening` changes |
| Decision | READY WITH ACCEPTED RISKS |
| Risks accepted by owner | 2026-12-01 (M-01, M-04, L-07, L-08, L-10, L-12, L-13) |
| Owner approval to publish | **Not given yet** |
| Pushed / public | **No** |
