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

- [x] The history was scanned for the actual local database password and for
      common token/key patterns.
- [x] No real secret was ever committed in the reviewed history.
- [x] No secret was found, so no rotation was required before publication.
- [x] History rewriting was not required; none was performed.
- [x] No push was made before explicit owner approval. The approved public
      repository is https://github.com/Scarff2005/devflow.

At audit time the repository had no remote and no secret was found in the eight
existing commits. It was published after approval on 2026-12-01; the public tree
was re-checked and contains only `.env.example` placeholders and documented demo
fixtures.

## D. Build and tests

- [x] Backend: `.\scripts\test-backend.ps1` exits 0.
- [x] Frontend: `.\scripts\test-frontend.ps1` exits 0.
- [x] Frontend production build: `npm run build` exits 0.
- [ ] Backend package: `.\mvnw.cmd -B verify` exits 0.
- [x] Or run `.\scripts\build-all.ps1` and confirm both artifacts exist.
- [x] The reported test counts match the actual Surefire/Vitest output.
- [x] No test was skipped or marked passing without being executed.

## E. Security review sign-off

- [x] `docs/SECURITY_AUDIT.md` has been read and accepted by the owner.
- [x] Critical findings: none unresolved.
- [x] High findings: none unresolved.
- [x] Medium findings: owner has accepted M-01 (local `db_owner`) and M-04 (no
      lockout/MFA), or they have been remediated.
- [x] Low/informational items are understood; no item was silently dropped.
- [x] The "READY WITH ACCEPTED RISKS" decision is accepted explicitly by the
      owner, not assumed. Owner acceptance recorded 2026-12-01.

## F. Deployment configuration (if publishing a running instance)

Not applicable: this publication is source-only. No running instance was
deployed. The checks below still apply before any deployment.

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

Status: the owner explicitly chose a public repository, so the private-first step
was not followed. Branch protection, secret scanning/push protection and
Dependabot alerts have not been verified in the GitHub repository settings;
configure them under **Settings → Security** before treating the repository as a
high-assurance release.

## H. Publication and aftercare

- [x] Owner gave explicit approval to push on 2026-12-01.
- [x] Push the reviewed branches (`main` and `security/audit-hardening`); no
      force-push was used.
- [x] Verify the public tree does not contain `.env` or generated artifacts.
- [ ] Watch Dependabot and security advisories.
- [x] No real credential was exposed, so no rotation was required.
- [x] The audit date, commits and accepted risks are recorded in
      `docs/SECURITY_AUDIT.md` and `docs/PUBLICATION_CHECKLIST.md`.

## Sign-off

| Item | Value |
| --- | --- |
| Audit date | 2026-12-01 |
| Commit reviewed | `6ba533f` plus the `security/audit-hardening` changes (head `a3ce831` at publication) |
| Decision | READY WITH ACCEPTED RISKS |
| Risks accepted by owner | 2026-12-01 (M-01, M-04, L-07, L-08, L-10, L-12, L-13) |
| Owner approval to publish | 2026-12-01 (public GitHub repository, both branches) |
| Pushed / public | **Yes** — https://github.com/Scarff2005/devflow |
