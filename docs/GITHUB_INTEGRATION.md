# GitHub Integration

DevFlow connects repositories to projects and links pull requests to tasks so delivery work stays traceable. The integration has two modes: **live** (real GitHub REST API and signed webhooks) and **demo** (seeded fixtures processed through the real webhook pipeline, explicitly labelled).

## 1. Modes

| | Demo (default) | Live |
| --- | --- | --- |
| Required configuration | none | `GITHUB_MODE=live` **and** a non-blank `GITHUB_TOKEN` |
| Repository list | Three seeded `northstar-labs/*` fixtures | Repositories visible to the token |
| Webhooks | Simulated from the UI | Registered on GitHub and delivered over HTTPS |
| Labels in UI | `DEMO REPOSITORY`, `Demo mode`, `Simulated` | `LIVE` |
| Data written | Seeded PRs, branches and webhook events | Real PR data from GitHub |

The mode is never inferred from a token alone. `DevFlowProperties.Github.isLive()` requires both the explicit mode and a token, which prevents accidental live calls when a developer has a token in their shell.

Demo data is never presented as real: the repository page carries a warning, webhook rows carry a `Simulated` badge, and the GitHub status card shows `DEMO`.

## 2. Configuration

Environment variables (loaded from `backend/.env` by `scripts/start-backend.ps1`):

```dotenv
GITHUB_MODE=demo
GITHUB_TOKEN=
GITHUB_WEBHOOK_SECRET=
APP_PUBLIC_BASE_URL=http://localhost:8080
APP_FRONTEND_BASE_URL=http://localhost:5173
```

For live mode:

```dotenv
GITHUB_MODE=live
GITHUB_TOKEN=ghp_xxx            # fine-grained token, repository access only
GITHUB_WEBHOOK_SECRET=<random>  # same value configured on GitHub
APP_PUBLIC_BASE_URL=https://your-tunnel.example.com
```

Never commit `backend/.env`. The repository ignores it. The token is only read by the backend and is never returned by an API response; the status endpoint reports only whether a token is present.

### Required GitHub token permissions

- **Fine-grained token** scoped to the repositories you intend to connect.
- Repository permissions: **Contents: read**, **Pull requests: read**, **Webhooks: read and write** (only if DevFlow should register hooks), **Metadata: read**.
- The classic `repo` scope also works but is broader than necessary.

## 3. Connecting a repository

1. Open **GitHub** in the workspace sidebar.
2. The available list comes from `GET /workspaces/{id}/github/available-repositories` (live GitHub or the demo whitelist).
3. Choose a project and connect the repository.
4. DevFlow stores `full_name`, owner, default branch, visibility, the project link and a `demo` flag.
5. Live mode can then **Sync pull requests** and **Configure webhook**.

A repository belongs to exactly one DevFlow project. Connecting the same repository twice is rejected. Pull request history is retained when a repository is disconnected, but the repository becomes inactive and webhooks stop being processed.

### Demo repository whitelist

```text
northstar-labs/devflow-platform
northstar-labs/payments-api
northstar-labs/mobile-companion
```

Arbitrary repository names are rejected in demo mode.

## 4. Pull request to task linking

When a pull request is synced or a webhook is processed, DevFlow searches the PR title, head branch and body for a task key matching:

```text
\b([A-Z][A-Z0-9]{1,9})-(\d+)\b
```

Examples: `DEV-105`, `feature/DEV-105-webhook-signatures`, `Fixes PAY-42`.

The task must belong to the repository's linked project. On a match:

- the PR is linked to the task;
- the head branch is linked as a `task_branches` row;
- activity records that the PR was linked;
- a merged PR marks the linked task `DONE` and stamps `completed_at`, then notifies the assignee and reporter.

A merged PR completes the task even if it is still in `TODO` or `IN_PROGRESS`; GitHub merging is treated as an external completion signal. This is the one deliberate exception to the manual workflow rules. Archived tasks are not changed.

Tasks without a matching key remain visible in the project PR list but do not affect task status.

## 5. Webhooks

### Endpoint

```text
POST /api/webhooks/github
```

Headers used:

- `X-GitHub-Event` — must be `pull_request` for processing;
- `X-GitHub-Delivery` — unique delivery ID for idempotency;
- `X-Hub-Signature-256` — `sha256=<hex HMAC of the raw body>`.

### Signature verification

`GithubWebhookService.verifySignature`:

1. rejects a missing payload, signature or configured secret;
2. requires the `sha256=` prefix;
3. computes HMAC-SHA256 over the exact raw request bytes with `GITHUB_WEBHOOK_SECRET` (the controller accepts `byte[]`, not a re-serialised object);
4. decodes the provided hex and compares with `MessageDigest.isEqual` (constant time);
5. fails closed on malformed hex or crypto errors;
6. rejects payloads over 1,000,000 bytes before signature work.

The controller passes the raw body string, not a re-serialised JSON object. Re-serialising would change whitespace and break the signature.

### Idempotency and status

Every delivery is stored in `webhook_events` before processing:

```text
RECEIVED -> PROCESSED
         -> IGNORED   (unsupported event/action or unconnected repository)
         -> FAILED    (processing exception; generic message, detail in server log)
```

If a delivery ID is already `PROCESSED` or `IGNORED`, the API returns `DUPLICATE` and does nothing. A `RECEIVED` or `FAILED` delivery can be retried by GitHub and will be reprocessed.

The repository audit panel shows the delivery ID, event, status, source (GitHub or Simulated), timestamps and a failure hint.

### Handled actions

`opened`, `reopened`, `edited`, `synchronize`, `closed`, `ready_for_review`, `converted_to_draft`.

Other event types are recorded as `IGNORED`, not dropped.

### Registering the webhook from DevFlow

`POST /workspaces/{id}/repositories/{repositoryId}/webhook` requires:

- live mode;
- a configured `GITHUB_WEBHOOK_SECRET`;
- `APP_PUBLIC_BASE_URL` that is not `localhost` or `127.0.0.1` (GitHub cannot reach it);
- manager/owner role.

DevFlow deletes an existing hook ID before creating a new one, stores the returned hook ID and marks the repository configured. The hook URL is:

```text
<APP_PUBLIC_BASE_URL>/api/webhooks/github
```

For local live testing, expose the backend with a tunnel such as ngrok and set `APP_PUBLIC_BASE_URL` to the public HTTPS URL. A tunnel is not started by the project and is not required for demo mode.

### Registering manually on GitHub

1. Repository → Settings → Webhooks → Add webhook.
2. Payload URL: `https://<public-host>/api/webhooks/github`.
3. Content type: `application/json`.
4. Secret: the same value as `GITHUB_WEBHOOK_SECRET`.
5. Events: **Pull requests** (and optionally **Pings**).
6. Confirm the ping appears in DevFlow as an ignored `ping` delivery.

## 6. Pull request synchronisation

`POST /workspaces/{id}/repositories/{repositoryId}/sync`:

- live mode only;
- calls the GitHub REST API for pull requests;
- upserts by `(repository_id, number)`;
- does not mark tasks complete from sync; completion is driven by a merged webhook, matching GitHub's delivery model;
- records an audit event with the number of PRs touched.

The initial connection in live mode fetches the repository and available metadata; sync is an explicit user action so rate limits and failures are visible.

## 7. Demo simulation

Demo mode provides a UI action to simulate `opened`, `merged`, `closed` or `reopened` for a seeded PR:

```http
POST /api/workspaces/1/github/demo-events
X-XSRF-TOKEN: <token>

{"repositoryId": 1, "number": 190, "action": "merged"}
```

The server:

1. requires a manager/owner;
2. rejects the call if live mode is active;
3. verifies the repository is a demo repository;
4. loads the seeded PR;
5. builds a realistic `pull_request` payload with `simulated=true`;
6. inserts a `RECEIVED` webhook event with a `demo-<uuid>` delivery ID;
7. runs the **real** `GithubWebhookProcessor`;
8. stores `PROCESSED`/`FAILED` and returns a receipt.

This exercises PR upsert, task linking, branch linking, activity, notifications and audit without contacting GitHub.

## 8. Security notes

- Tokens and webhook secrets live only in backend environment variables.
- The webhook route bypasses CSRF because it is not a browser session route; it is authenticated by HMAC over the raw body.
- Signature comparison is constant time and fails closed.
- Delivery IDs prevent replay of already-processed events.
- Repository names are matched case-insensitively but only active connections are processed.
- The demo mode cannot run when live mode is active, and live calls cannot run in demo mode.
- API errors surface stable codes; GitHub failures return `502 GITHUB_ERROR` without leaking the token.
- Rotate the webhook secret if it is exposed; delete and re-register the hook.

## 9. Failure handling

| Situation | Behaviour |
| --- | --- |
| Invalid signature | `401 INVALID_WEBHOOK_SIGNATURE`; nothing stored |
| Missing delivery/event header | `422 BUSINESS_RULE` |
| Unsupported event | Stored as `IGNORED` with a reason |
| Repository not connected | Stored as `IGNORED` |
| Processing exception | Stored as `FAILED` with a generic message; detail stays in the server log, activity not falsely recorded |
| Duplicate processed delivery | `DUPLICATE`, no reprocessing |
| GitHub API outage during sync | `502 GITHUB_ERROR`; the UI shows the message and existing data stays intact |
| Localhost webhook registration | `422 BUSINESS_RULE` with a tunnel hint |

## 10. Limitations and next steps

- Only pull request events are processed today; issues, checks and deployments are recorded as ignored.
- The integration does not post commit statuses or comments back to GitHub.
- Sync is pull-based; there is no background poller. Production would add a scheduled reconciliation job.
- A single webhook secret is shared by all connected repositories.
- No installation-level GitHub App; the personal/fine-grained token model is simpler for a learning project.

## 11. Local test recipe (demo)

1. Start the backend and frontend.
2. Sign in as `owner@devflow.local`.
3. Open **GitHub** → **northstar-labs/devflow-platform**.
4. Find open PR **#190 DEV-106** and click **Merge**.
5. Confirm the success toast, the new `PROCESSED` simulated delivery and the task changing to `DONE` on the board.
6. Open the task to see activity: “DEV-106 was completed by merged pull request #190”.

To test live mode, provide a token and a public tunnel, set `GITHUB_MODE=live`, connect a repository, register the webhook and open a real pull request whose title contains a task key.
