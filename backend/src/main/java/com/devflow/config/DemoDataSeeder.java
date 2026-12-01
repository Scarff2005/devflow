package com.devflow.config;

import com.devflow.entity.ActivityLog;
import com.devflow.entity.AuditLog;
import com.devflow.entity.GithubRepository;
import com.devflow.entity.Label;
import com.devflow.entity.Notification;
import com.devflow.entity.Project;
import com.devflow.entity.ProjectMember;
import com.devflow.entity.PullRequest;
import com.devflow.entity.Sprint;
import com.devflow.entity.SprintTask;
import com.devflow.entity.Task;
import com.devflow.entity.TaskBranch;
import com.devflow.entity.TaskComment;
import com.devflow.entity.User;
import com.devflow.entity.WebhookEvent;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceInvitation;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.PullRequestState;
import com.devflow.entity.enums.SprintStatus;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.UserStatus;
import com.devflow.entity.enums.WebhookStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.repository.ActivityLogRepository;
import com.devflow.repository.AuditLogRepository;
import com.devflow.repository.GithubRepositoryRepository;
import com.devflow.repository.LabelRepository;
import com.devflow.repository.NotificationRepository;
import com.devflow.repository.ProjectMemberRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.PullRequestRepository;
import com.devflow.repository.SprintRepository;
import com.devflow.repository.SprintTaskRepository;
import com.devflow.repository.TaskBranchRepository;
import com.devflow.repository.TaskCommentRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WebhookEventRepository;
import com.devflow.repository.WorkspaceInvitationRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Creates a coherent demo workspace on first start. Every number shown in the
 * UI comes from these rows; nothing is random and nothing is simulated as a
 * live GitHub delivery. Demo webhook events are explicitly marked simulated.
 */
@Component
@Profile("!test")
@ConditionalOnProperty(name = "devflow.seed-demo", havingValue = "true", matchIfMissing = false)
public class DemoDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);
    private static final String DEMO_PASSWORD = "Demo!Pass2026";

    private final UserRepository userRepository;
    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final LabelRepository labelRepository;
    private final SprintRepository sprintRepository;
    private final SprintTaskRepository sprintTaskRepository;
    private final TaskRepository taskRepository;
    private final TaskCommentRepository commentRepository;
    private final GithubRepositoryRepository githubRepositoryRepository;
    private final PullRequestRepository pullRequestRepository;
    private final TaskBranchRepository taskBranchRepository;
    private final WebhookEventRepository webhookEventRepository;
    private final NotificationRepository notificationRepository;
    private final ActivityLogRepository activityLogRepository;
    private final AuditLogRepository auditLogRepository;
    private final WorkspaceInvitationRepository invitationRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper;
    private final DevFlowProperties properties;

    public DemoDataSeeder(UserRepository userRepository,
                          WorkspaceRepository workspaceRepository,
                          WorkspaceMemberRepository workspaceMemberRepository,
                          ProjectRepository projectRepository,
                          ProjectMemberRepository projectMemberRepository,
                          LabelRepository labelRepository,
                          SprintRepository sprintRepository,
                          SprintTaskRepository sprintTaskRepository,
                          TaskRepository taskRepository,
                          TaskCommentRepository commentRepository,
                          GithubRepositoryRepository githubRepositoryRepository,
                          PullRequestRepository pullRequestRepository,
                          TaskBranchRepository taskBranchRepository,
                          WebhookEventRepository webhookEventRepository,
                          NotificationRepository notificationRepository,
                          ActivityLogRepository activityLogRepository,
                          AuditLogRepository auditLogRepository,
                          WorkspaceInvitationRepository invitationRepository,
                          PasswordEncoder passwordEncoder,
                          ObjectMapper objectMapper,
                          DevFlowProperties properties) {
        this.userRepository = userRepository;
        this.workspaceRepository = workspaceRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.labelRepository = labelRepository;
        this.sprintRepository = sprintRepository;
        this.sprintTaskRepository = sprintTaskRepository;
        this.taskRepository = taskRepository;
        this.commentRepository = commentRepository;
        this.githubRepositoryRepository = githubRepositoryRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.taskBranchRepository = taskBranchRepository;
        this.webhookEventRepository = webhookEventRepository;
        this.notificationRepository = notificationRepository;
        this.activityLogRepository = activityLogRepository;
        this.auditLogRepository = auditLogRepository;
        this.invitationRepository = invitationRepository;
        this.passwordEncoder = passwordEncoder;
        this.objectMapper = objectMapper;
        this.properties = properties;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!isLocalBaseUrl(properties.getPublicBaseUrl()) && !properties.getDemo().isAllowRemoteSeed()) {
            log.error("DevFlow demo seed skipped: APP_PUBLIC_BASE_URL is not localhost and "
                    + "ALLOW_REMOTE_DEMO_SEED is false. The demo owner password is a known fixture "
                    + "and must not be seeded into a public deployment.");
            return;
        }
        if (userRepository.count() > 0) {
            log.info("DevFlow demo seed skipped: users already exist.");
            return;
        }
        if (!isLocalBaseUrl(properties.getPublicBaseUrl())) {
            log.warn("Seeding known demo credentials into a non-local deployment because "
                    + "ALLOW_REMOTE_DEMO_SEED=true. Change the demo passwords before exposing this instance.");
        }
        log.info("Seeding DevFlow demo workspace...");
        Instant now = Instant.now();
        LocalDate today = LocalDate.now();

        User naledi = user("owner@devflow.local", "Naledi Mokoena", "Head of Engineering");
        User daniel = user("pm@devflow.local", "Daniel Ferreira", "Delivery Lead");
        User sibusiso = user("dev@devflow.local", "Sibusiso Dlamini", "Software Engineer");
        User ayesha = user("dev2@devflow.local", "Ayesha Patel", "Frontend Engineer");
        User marcus = user("dev3@devflow.local", "Marcus Chen", "Backend Engineer");

        Workspace workspace = new Workspace();
        workspace.setName("Northstar Labs");
        workspace.setSlug("northstar-labs");
        workspace.setDescription("Product engineering for developer tooling and payment infrastructure.");
        workspace.setOwner(naledi);
        workspace.setCreatedAt(now.minus(90, ChronoUnit.DAYS));
        workspaceRepository.save(workspace);

        membership(workspace, naledi, WorkspaceRole.WORKSPACE_OWNER, now.minus(90, ChronoUnit.DAYS));
        membership(workspace, daniel, WorkspaceRole.PROJECT_MANAGER, now.minus(82, ChronoUnit.DAYS));
        membership(workspace, sibusiso, WorkspaceRole.DEVELOPER, now.minus(79, ChronoUnit.DAYS));
        membership(workspace, ayesha, WorkspaceRole.DEVELOPER, now.minus(74, ChronoUnit.DAYS));
        membership(workspace, marcus, WorkspaceRole.DEVELOPER, now.minus(61, ChronoUnit.DAYS));

        Project devflow = project(workspace, daniel, "DEV", "DevFlow Platform",
                "The delivery platform itself: board, sprints, traceability and analytics.",
                ProjectStatus.ACTIVE, today.minusDays(60), today.plusDays(60));
        Project payments = project(workspace, daniel, "PAY", "Payments API",
                "Payment validation, idempotency and settlement services.",
                ProjectStatus.ACTIVE, today.minusDays(45), today.plusDays(30));
        Project mobile = project(workspace, naledi, "MOB", "Mobile Companion",
                "A focused mobile surface for on-call engineers and release managers.",
                ProjectStatus.ON_HOLD, today.minusDays(30), today.plusDays(75));

        projectMember(devflow, daniel, now.minus(60, ChronoUnit.DAYS));
        projectMember(devflow, sibusiso, now.minus(59, ChronoUnit.DAYS));
        projectMember(devflow, ayesha, now.minus(59, ChronoUnit.DAYS));
        projectMember(devflow, marcus, now.minus(50, ChronoUnit.DAYS));
        projectMember(devflow, naledi, now.minus(60, ChronoUnit.DAYS));

        projectMember(payments, daniel, now.minus(45, ChronoUnit.DAYS));
        projectMember(payments, sibusiso, now.minus(44, ChronoUnit.DAYS));
        projectMember(payments, marcus, now.minus(44, ChronoUnit.DAYS));

        projectMember(mobile, naledi, now.minus(30, ChronoUnit.DAYS));
        projectMember(mobile, ayesha, now.minus(29, ChronoUnit.DAYS));

        Map<String, Label> devLabels = labels(devflow);
        Map<String, Label> payLabels = labels(payments);
        Map<String, Label> mobLabels = labels(mobile);

        Sprint sprint13 = sprint(devflow, "Sprint 13 — Foundations",
                "Ship secure sessions, workspace isolation and the first design tokens.",
                SprintStatus.COMPLETED, today.minusDays(28), today.minusDays(15),
                now.minus(28, ChronoUnit.DAYS), now.minus(15, ChronoUnit.DAYS));

        Sprint sprint14 = sprint(devflow, "Sprint 14 — Reliability",
                "Close the loop between pull requests, tasks and sprint outcomes.",
                SprintStatus.ACTIVE, today.minusDays(5), today.plusDays(9),
                now.minus(5, ChronoUnit.DAYS), null);

        Sprint sprint15 = sprint(devflow, "Sprint 15 — Integrations",
                "Deepen GitHub workflows and prepare the mobile read-only surface.",
                SprintStatus.PLANNED, today.plusDays(10), today.plusDays(24), null, null);

        Sprint paySprint = sprint(payments, "Sprint 08 — Checkout reliability",
                "Make checkout retries safe and observable.",
                SprintStatus.ACTIVE, today.minusDays(3), today.plusDays(11),
                now.minus(3, ChronoUnit.DAYS), null);

        Sprint mobSprint = sprint(mobile, "Sprint 02 — Mobile groundwork",
                "Validate the offline task cache and notification permissions.",
                SprintStatus.PLANNED, today.plusDays(7), today.plusDays(21), null, null);

        Task dev104 = task(devflow, 104, "Fix payment validation regression",
                "Card expiry validation accepted dates in the past when the browser locale used a two-digit year. "
                        + "Add a server-side guard, a regression test and a clear validation message.",
                TaskStatus.DONE, TaskPriority.HIGH, sibusiso, daniel, sprint13,
                today.minusDays(17), now.minus(24, ChronoUnit.DAYS), now.minus(16, ChronoUnit.DAYS),
                List.of(devLabels.get("bug"), devLabels.get("feature")));

        task(devflow, 101, "Harden session fixation handling",
                "Rotate the session identifier on login and registration. Verify the CSRF cookie survives the flow.",
                TaskStatus.DONE, TaskPriority.HIGH, sibusiso, daniel, sprint13,
                today.minusDays(18), now.minus(26, ChronoUnit.DAYS), now.minus(19, ChronoUnit.DAYS),
                List.of(devLabels.get("bug"), devLabels.get("tech-debt")));

        task(devflow, 102, "Introduce workspace-level access checks",
                "Every child resource must be loaded through its workspace. Add IDOR tests for projects and tasks.",
                TaskStatus.DONE, TaskPriority.URGENT, marcus, naledi, sprint13,
                today.minusDays(19), now.minus(27, ChronoUnit.DAYS), now.minus(20, ChronoUnit.DAYS),
                List.of(devLabels.get("feature"), devLabels.get("tech-debt")));

        task(devflow, 103, "Design system tokens",
                "Define graphite surfaces, the copper accent, spacing and typography tokens for the product UI.",
                TaskStatus.DONE, TaskPriority.MEDIUM, ayesha, daniel, sprint13,
                today.minusDays(16), now.minus(26, ChronoUnit.DAYS), now.minus(17, ChronoUnit.DAYS),
                List.of(devLabels.get("improvement"), devLabels.get("documentation")));

        Task dev105 = task(devflow, 105, "Verify GitHub webhook signatures",
                "Validate X-Hub-Signature-256 with HMAC-SHA256 before touching the payload. Record duplicate deliveries.",
                TaskStatus.IN_PROGRESS, TaskPriority.HIGH, sibusiso, daniel, sprint14,
                today.plusDays(3), now.minus(12, ChronoUnit.DAYS), null,
                List.of(devLabels.get("feature"), devLabels.get("bug")));

        task(devflow, 106, "Kanban optimistic updates",
                "Move cards immediately, roll back on a 409 stale-write response, and explain the conflict in a toast.",
                TaskStatus.IN_REVIEW, TaskPriority.MEDIUM, ayesha, daniel, sprint14,
                today.plusDays(5), now.minus(10, ChronoUnit.DAYS), null,
                List.of(devLabels.get("improvement"), devLabels.get("feature")));

        task(devflow, 107, "Analytics query performance",
                "Replace per-project count loops on the dashboard with grouped queries where it materially helps.",
                TaskStatus.TODO, TaskPriority.MEDIUM, marcus, daniel, sprint14,
                today.plusDays(7), now.minus(8, ChronoUnit.DAYS), null,
                List.of(devLabels.get("tech-debt")));

        Task dev108 = task(devflow, 108, "Sprint rollover rules",
                "When a sprint closes, carry incomplete work to a planned sprint or back to the backlog. Keep history.",
                TaskStatus.BLOCKED, TaskPriority.HIGH, sibusiso, naledi, sprint14,
                today.minusDays(2), now.minus(9, ChronoUnit.DAYS), null,
                List.of(devLabels.get("feature"), devLabels.get("bug")));

        task(devflow, 109, "Audit log viewer",
                "Expose workspace audit events to the owner with event type, actor, IP and timestamp.",
                TaskStatus.BACKLOG, TaskPriority.LOW, null, daniel, null,
                null, now.minus(6, ChronoUnit.DAYS), null,
                List.of(devLabels.get("feature")));

        task(devflow, 110, "Notification stream reconnect",
                "Reconnect the SSE stream with backoff and fall back to polling when the tab was suspended.",
                TaskStatus.TODO, TaskPriority.LOW, ayesha, daniel, sprint14,
                today.plusDays(8), now.minus(5, ChronoUnit.DAYS), null,
                List.of(devLabels.get("improvement")));

        task(devflow, 111, "Repository connection flow",
                "Select a GitHub repository, associate it with a project and explain the demo/live distinction.",
                TaskStatus.IN_PROGRESS, TaskPriority.MEDIUM, marcus, daniel, sprint14,
                today.plusDays(2), now.minus(4, ChronoUnit.DAYS), null,
                List.of(devLabels.get("feature")));

        task(devflow, 112, "Clean up task deletion rules",
                "Allow hard deletion only for unlinked backlog tasks. Everything else must be archived safely.",
                TaskStatus.DONE, TaskPriority.LOW, sibusiso, daniel, sprint14,
                today.plusDays(1), now.minus(7, ChronoUnit.DAYS), now.minus(1, ChronoUnit.DAYS),
                List.of(devLabels.get("tech-debt")));

        task(devflow, 113, "Rate-limit authentication endpoints",
                "Apply a small per-IP fixed window to login and registration and return a useful Retry-After header.",
                TaskStatus.TODO, TaskPriority.HIGH, null, daniel, sprint15,
                today.plusDays(18), now.minus(2, ChronoUnit.DAYS), null,
                List.of(devLabels.get("feature")));

        task(devflow, 114, "Document webhook setup",
                "Walk through token scopes, ngrok, webhook secrets and delivery replay in the operator guide.",
                TaskStatus.BACKLOG, TaskPriority.LOW, null, naledi, null,
                null, now.minus(3, ChronoUnit.DAYS), null,
                List.of(devLabels.get("documentation")));

        task(devflow, 115, "Responsive Kanban",
                "Keep the board usable at 1024px and below with horizontal columns and a compact filter bar.",
                TaskStatus.BACKLOG, TaskPriority.MEDIUM, ayesha, naledi, null,
                null, now.minus(2, ChronoUnit.DAYS), null,
                List.of(devLabels.get("improvement")));

        Task pay2 = task(payments, 2, "Idempotency keys for checkout",
                "Persist request keys and return the original response for duplicate submissions.",
                TaskStatus.IN_PROGRESS, TaskPriority.HIGH, marcus, daniel, paySprint,
                today.plusDays(4), now.minus(7, ChronoUnit.DAYS), null,
                List.of(payLabels.get("feature"), payLabels.get("bug")));

        task(payments, 1, "Validate card expiry on the server",
                "Reject expired cards in the API even when the client validation is bypassed.",
                TaskStatus.DONE, TaskPriority.HIGH, marcus, daniel, paySprint,
                today.minusDays(2), now.minus(9, ChronoUnit.DAYS), now.minus(2, ChronoUnit.DAYS),
                List.of(payLabels.get("bug")));

        task(payments, 3, "Webhook retry policy",
                "Define exponential retries and a dead-letter path for failed settlement events.",
                TaskStatus.BLOCKED, TaskPriority.URGENT, sibusiso, daniel, paySprint,
                today.minusDays(1), now.minus(6, ChronoUnit.DAYS), null,
                List.of(payLabels.get("feature"), payLabels.get("tech-debt")));

        task(payments, 4, "PCI logging review",
                "Remove card data from debug logs and document retention for payment events.",
                TaskStatus.TODO, TaskPriority.HIGH, null, daniel, paySprint,
                today.plusDays(9), now.minus(5, ChronoUnit.DAYS), null,
                List.of(payLabels.get("tech-debt"), payLabels.get("documentation")));

        task(payments, 5, "Settlement dashboard copy",
                "Clarify the difference between authorised, captured and settled amounts.",
                TaskStatus.IN_REVIEW, TaskPriority.LOW, ayesha, daniel, paySprint,
                today.plusDays(6), now.minus(3, ChronoUnit.DAYS), null,
                List.of(payLabels.get("documentation")));

        task(payments, 6, "Refund reconciliation job",
                "Reconcile refunds nightly and alert when the ledger and provider disagree.",
                TaskStatus.BACKLOG, TaskPriority.MEDIUM, null, daniel, null,
                null, now.minus(2, ChronoUnit.DAYS), null,
                List.of(payLabels.get("feature")));

        task(mobile, 1, "Offline task cache",
                "Cache the assigned task list for 24 hours and make the stale state explicit.",
                TaskStatus.TODO, TaskPriority.MEDIUM, ayesha, naledi, mobSprint,
                today.plusDays(12), now.minus(4, ChronoUnit.DAYS), null,
                List.of(mobLabels.get("feature")));

        task(mobile, 2, "Push notification permissions",
                "Explain why notifications matter before asking for OS permission.",
                TaskStatus.TODO, TaskPriority.LOW, ayesha, naledi, mobSprint,
                today.plusDays(14), now.minus(3, ChronoUnit.DAYS), null,
                List.of(mobLabels.get("improvement")));

        task(mobile, 3, "Board gestures",
                "Define the mobile gesture model for moving a task without hiding its status.",
                TaskStatus.BACKLOG, TaskPriority.MEDIUM, null, naledi, null,
                null, now.minus(2, ChronoUnit.DAYS), null,
                List.of(mobLabels.get("feature")));

        task(mobile, 4, "Release note draft",
                "Draft the first mobile release note and link it to the release checklist.",
                TaskStatus.BACKLOG, TaskPriority.LOW, null, naledi, null,
                null, now.minus(1, ChronoUnit.DAYS), null,
                List.of(mobLabels.get("documentation")));

        devflow.setNextTaskNumber(116);
        payments.setNextTaskNumber(7);
        mobile.setNextTaskNumber(5);

        assignSprint(sprint13, devflow, 101, 102, 103, 104);
        assignSprint(sprint14, devflow, 105, 106, 107, 108, 110, 111, 112);
        assignSprint(sprint15, devflow, 113);
        assignSprint(paySprint, payments, 1, 2, 3, 4, 5);
        assignSprint(mobSprint, mobile, 1, 2);

        comment(dev104, daniel, "Reproduced with a two-digit year and a stale locale. Please add a regression test.",
                now.minus(22, ChronoUnit.DAYS));
        comment(dev104, sibusiso, "Guard added on the server, plus a test for the 2099 boundary. PR #184 is ready.",
                now.minus(18, ChronoUnit.DAYS));
        comment(dev105, sibusiso, "Verifying the raw body before parsing. Duplicate delivery IDs now return 200.",
                now.minus(2, ChronoUnit.DAYS));
        comment(dev108, naledi, "Blocked on the decision about whether completed sprint task history should stay visible.",
                now.minus(1, ChronoUnit.DAYS));

        GithubRepository devRepo = repository(workspace, devflow, "northstar-labs", "devflow-platform",
                "northstar-labs/devflow-platform", "main", true, daniel, now.minus(55, ChronoUnit.DAYS));
        GithubRepository payRepo = repository(workspace, payments, "northstar-labs", "payments-api",
                "northstar-labs/payments-api", "main", true, daniel, now.minus(40, ChronoUnit.DAYS));

        PullRequest pr184 = pullRequest(devRepo, dev104, 184, "DEV-104: Fix payment validation regression",
                PullRequestState.MERGED, "sibusiso-dev", "feature/DEV-104-payment-validation", "main",
                true, now.minus(18, ChronoUnit.DAYS), now.minus(16, ChronoUnit.DAYS),
                6, 124, 37);
        pullRequest(devRepo, devflowTask(devflow, 101), 181, "DEV-101: Rotate the session identifier on login",
                PullRequestState.MERGED, "sibusiso-dev", "feature/DEV-101-session-fixation", "main",
                false, now.minus(21, ChronoUnit.DAYS), now.minus(19, ChronoUnit.DAYS),
                3, 58, 14);
        pullRequest(devRepo, dev105, 187, "DEV-105: Verify GitHub webhook signatures",
                PullRequestState.OPEN, "sibusiso-dev", "feature/DEV-105-webhook-signature", "main",
                false, now.minus(2, ChronoUnit.DAYS), null,
                8, 210, 14);
        pullRequest(devRepo, devflowTask(devflow, 106), 190, "DEV-106: Kanban optimistic updates",
                PullRequestState.OPEN, "ayesha-dev", "feature/DEV-106-kanban-optimistic", "main",
                false, now.minus(1, ChronoUnit.DAYS), null,
                11, 326, 42);
        pullRequest(devRepo, devflowTask(devflow, 108), 188, "DEV-108: Sprint rollover rules",
                PullRequestState.OPEN, "marcus-chen", "feature/DEV-108-sprint-rollover", "main",
                true, now.minus(3, ChronoUnit.DAYS), null,
                5, 98, 6);
        pullRequest(devRepo, null, 192, "chore: upgrade build tooling",
                PullRequestState.OPEN, "marcus-chen", "chore/build-tooling", "main",
                false, now.minus(1, ChronoUnit.DAYS), null,
                2, 12, 9);
        pullRequest(payRepo, pay2, 72, "PAY-2: Idempotency keys for checkout",
                PullRequestState.OPEN, "marcus-chen", "feature/PAY-2-idempotency", "main",
                false, now.minus(2, ChronoUnit.DAYS), null,
                9, 184, 28);
        pullRequest(payRepo, taskRepository.findByProjectIdAndTaskKeyIgnoreCase(payments.getId(), "PAY-1").orElseThrow(),
                69, "PAY-1: Server-side card expiry validation",
                PullRequestState.MERGED, "marcus-chen", "feature/PAY-1-card-expiry", "main",
                false, now.minus(4, ChronoUnit.DAYS), now.minus(2, ChronoUnit.DAYS),
                4, 74, 11);

        branch(dev104, devRepo, "feature/DEV-104-payment-validation");
        branch(devflowTask(devflow, 101), devRepo, "feature/DEV-101-session-fixation");
        branch(dev105, devRepo, "feature/DEV-105-webhook-signature");
        branch(devflowTask(devflow, 106), devRepo, "feature/DEV-106-kanban-optimistic");
        branch(devflowTask(devflow, 108), devRepo, "feature/DEV-108-sprint-rollover");
        branch(pay2, payRepo, "feature/PAY-2-idempotency");

        webhookEvent("seed-pr-184-merged", "pull_request", "closed",
                "northstar-labs/devflow-platform", WebhookStatus.PROCESSED, null,
                pr184.getNumber(), now.minus(16, ChronoUnit.DAYS));
        webhookEvent("seed-pr-187-opened", "pull_request", "opened",
                "northstar-labs/devflow-platform", WebhookStatus.PROCESSED, null,
                187, now.minus(2, ChronoUnit.DAYS));
        webhookEvent("seed-ping", "ping", null,
                "northstar-labs/devflow-platform", WebhookStatus.IGNORED,
                "Ping acknowledged; no action required.", null, now.minus(50, ChronoUnit.DAYS));
        webhookEvent("seed-failed-delivery", "pull_request", "edited",
                "northstar-labs/devflow-platform", WebhookStatus.FAILED,
                "Seeded example: the repository was temporarily unavailable.", 190,
                now.minus(1, ChronoUnit.DAYS));

        activity(workspace, devflow, null, naledi, "WORKSPACE_CREATED", "WORKSPACE", workspace.getId(),
                naledi.getDisplayName() + " created Northstar Labs", now.minus(90, ChronoUnit.DAYS));
        activity(workspace, devflow, null, daniel, "PROJECT_CREATED", "PROJECT", devflow.getId(),
                daniel.getDisplayName() + " created DevFlow Platform", now.minus(60, ChronoUnit.DAYS));
        activity(workspace, devflow, dev104, sibusiso, "TASK_STATUS_CHANGED", "TASK", dev104.getId(),
                "Sibusiso moved DEV-104 to In Review", now.minus(17, ChronoUnit.DAYS));
        activity(workspace, devflow, dev104, null, "PULL_REQUEST_MERGED", "PULL_REQUEST", pr184.getId(),
                "GitHub pull request #184 was merged", now.minus(16, ChronoUnit.DAYS));
        activity(workspace, devflow, dev104, sibusiso, "TASK_COMPLETED_BY_PR", "TASK", dev104.getId(),
                "DEV-104 was completed by merged pull request #184", now.minus(16, ChronoUnit.DAYS));
        activity(workspace, devflow, dev105, sibusiso, "COMMENT_ADDED", "COMMENT", dev105.getId(),
                "Sibusiso commented on DEV-105", now.minus(2, ChronoUnit.DAYS));
        activity(workspace, devflow, dev108, naledi, "TASK_STATUS_CHANGED", "TASK", dev108.getId(),
                "Naledi moved DEV-108 to Blocked", now.minus(1, ChronoUnit.DAYS));
        activity(workspace, devflow, devflowTask(devflow, 106), ayesha, "TASK_STATUS_CHANGED", "TASK",
                devflowTask(devflow, 106).getId(),
                "Ayesha moved DEV-106 to In Review", now.minus(1, ChronoUnit.DAYS));
        activity(workspace, payments, pay2, marcus, "TASK_STATUS_CHANGED", "TASK", pay2.getId(),
                "Marcus moved PAY-2 to In Progress", now.minus(2, ChronoUnit.DAYS));

        notification(sibusiso, workspace, NotificationType.PULL_REQUEST_MERGED,
                "DEV-104 completed by pull request #184",
                "Your merged pull request completed the task.",
                "/w/" + workspace.getId() + "/projects/" + devflow.getId() + "/tasks/" + dev104.getId(),
                now.minus(16, ChronoUnit.DAYS), now.minus(15, ChronoUnit.DAYS));
        notification(sibusiso, workspace, NotificationType.TASK_ASSIGNED,
                "You were assigned DEV-105",
                "Verify GitHub webhook signatures",
                "/w/" + workspace.getId() + "/projects/" + devflow.getId() + "/tasks/" + dev105.getId(),
                now.minus(12, ChronoUnit.DAYS), null);
        notification(sibusiso, workspace, NotificationType.COMMENT_ADDED,
                "New comment on DEV-105",
                "Daniel asked for a duplicate-delivery test.",
                "/w/" + workspace.getId() + "/projects/" + devflow.getId() + "/tasks/" + dev105.getId(),
                now.minus(1, ChronoUnit.DAYS), null);
        notification(daniel, workspace, NotificationType.TASK_STATUS_CHANGED,
                "DEV-108 is now Blocked",
                "Naledi moved the sprint rollover task to Blocked.",
                "/w/" + workspace.getId() + "/projects/" + devflow.getId() + "/tasks/" + dev108.getId(),
                now.minus(1, ChronoUnit.DAYS), null);
        notification(ayesha, workspace, NotificationType.TASK_ASSIGNED,
                "You were assigned DEV-110",
                "Notification stream reconnect",
                "/w/" + workspace.getId() + "/projects/" + devflow.getId() + "/tasks/"
                        + devflowTask(devflow, 110).getId(),
                now.minus(5, ChronoUnit.DAYS), now.minus(4, ChronoUnit.DAYS));
        notification(naledi, workspace, NotificationType.SPRINT_STARTED,
                "Sprint 14 — Reliability started",
                "The sprint runs until " + today.plusDays(9) + ".",
                "/w/" + workspace.getId() + "/projects/" + devflow.getId() + "/sprints",
                now.minus(5, ChronoUnit.DAYS), null);

        audit(workspace, naledi, "WORKSPACE_CREATED", "Created Northstar Labs", now.minus(90, ChronoUnit.DAYS));
        audit(workspace, daniel, "PROJECT_CREATED", "DEV DevFlow Platform", now.minus(60, ChronoUnit.DAYS));
        audit(workspace, daniel, "MEMBER_ROLE_CHANGED", "Sibusiso Dlamini: DEVELOPER", now.minus(79, ChronoUnit.DAYS));
        audit(workspace, daniel, "REPOSITORY_CONNECTED", "northstar-labs/devflow-platform (demo)",
                now.minus(55, ChronoUnit.DAYS));
        audit(workspace, naledi, "INVITATION_CREATED", "Invited new.developer@example.com as DEVELOPER",
                now.minus(1, ChronoUnit.DAYS));

        WorkspaceInvitation invitation = new WorkspaceInvitation();
        invitation.setWorkspace(workspace);
        invitation.setEmail("new.developer@example.com");
        invitation.setRole(WorkspaceRole.DEVELOPER);
        invitation.setToken("demo-invitation-northstar-2026");
        invitation.setInvitedBy(daniel);
        invitation.setExpiresAt(now.plus(6, ChronoUnit.DAYS));
        invitation.setCreatedAt(now.minus(1, ChronoUnit.DAYS));
        invitationRepository.save(invitation);

        log.info("DevFlow demo seed complete. Sign in with owner@devflow.local / {}", DEMO_PASSWORD);
    }

    private User user(String email, String name, String jobTitle) {
        User user = new User();
        user.setEmail(email);
        user.setDisplayName(name);
        user.setJobTitle(jobTitle);
        user.setPasswordHash(passwordEncoder.encode(DEMO_PASSWORD));
        user.setStatus(UserStatus.ACTIVE);
        user.setCreatedAt(Instant.now().minus(90 + Math.abs(email.hashCode() % 20), ChronoUnit.DAYS));
        return userRepository.save(user);
    }

    private void membership(Workspace workspace, User user, WorkspaceRole role, Instant joinedAt) {
        WorkspaceMember member = new WorkspaceMember();
        member.setWorkspace(workspace);
        member.setUser(user);
        member.setRole(role);
        member.setCreatedAt(joinedAt);
        workspaceMemberRepository.save(member);
    }

    private Project project(Workspace workspace, User owner, String key, String name, String description,
                            ProjectStatus status, LocalDate start, LocalDate due) {
        Project project = new Project();
        project.setWorkspace(workspace);
        project.setOwner(owner);
        project.setKey(key);
        project.setName(name);
        project.setDescription(description);
        project.setStatus(status);
        project.setStartDate(start);
        project.setDueDate(due);
        project.setNextTaskNumber(1);
        project.setCreatedAt(Instant.now().minus(60, ChronoUnit.DAYS));
        return projectRepository.save(project);
    }

    private void projectMember(Project project, User user, Instant addedAt) {
        ProjectMember member = new ProjectMember();
        member.setProject(project);
        member.setUser(user);
        member.setCreatedAt(addedAt);
        projectMemberRepository.save(member);
    }

    private Map<String, Label> labels(Project project) {
        Map<String, Label> labels = new HashMap<>();
        labels.put("bug", label(project, "bug", "#EF6A6A"));
        labels.put("feature", label(project, "feature", "#5B9BD5"));
        labels.put("improvement", label(project, "improvement", "#63B38C"));
        labels.put("documentation", label(project, "documentation", "#9AA4B2"));
        labels.put("tech-debt", label(project, "tech-debt", "#E8A33D"));
        return labels;
    }

    private Label label(Project project, String name, String color) {
        Label label = new Label();
        label.setProject(project);
        label.setName(name);
        label.setColor(color);
        return labelRepository.save(label);
    }

    private Sprint sprint(Project project, String name, String goal, SprintStatus status,
                          LocalDate start, LocalDate end, Instant startedAt, Instant completedAt) {
        Sprint sprint = new Sprint();
        sprint.setProject(project);
        sprint.setName(name);
        sprint.setGoal(goal);
        sprint.setStatus(status);
        sprint.setStartDate(start);
        sprint.setEndDate(end);
        sprint.setStartedAt(startedAt);
        sprint.setCompletedAt(completedAt);
        sprint.setCreatedAt(Instant.now().minus(30, ChronoUnit.DAYS));
        return sprintRepository.save(sprint);
    }

    private Task task(Project project, int number, String title, String description, TaskStatus status,
                      TaskPriority priority, User assignee, User reporter, Sprint sprint, LocalDate dueDate,
                      Instant createdAt, Instant completedAt, List<Label> labels) {
        Task task = new Task();
        task.setProject(project);
        task.setNumber(number);
        task.setTaskKey(project.getKey() + "-" + number);
        task.setTitle(title);
        task.setDescription(description);
        task.setStatus(status);
        task.setPriority(priority);
        task.setAssignee(assignee);
        task.setReporter(reporter);
        task.setSprint(sprint);
        task.setDueDate(dueDate);
        task.setCompletedAt(completedAt);
        task.setCreatedAt(createdAt);
        task.setUpdatedAt(completedAt != null ? completedAt : createdAt);
        task.getLabels().addAll(labels);
        return taskRepository.save(task);
    }

    private Task devflowTask(Project project, int number) {
        return taskRepository.findByProjectIdAndTaskKeyIgnoreCase(project.getId(), project.getKey() + "-" + number)
                .orElseThrow();
    }

    private void assignSprint(Sprint sprint, Project project, int... numbers) {
        for (int number : numbers) {
            Task task = taskRepository.findByProjectIdAndTaskKeyIgnoreCase(
                    project.getId(), project.getKey() + "-" + number).orElseThrow();
            SprintTask assignment = new SprintTask();
            assignment.setSprint(sprint);
            assignment.setTask(task);
            assignment.setCreatedAt(sprint.getStartedAt() == null
                    ? sprint.getCreatedAt() : sprint.getStartedAt());
            sprintTaskRepository.save(assignment);
        }
    }

    private void comment(Task task, User author, String body, Instant createdAt) {
        TaskComment comment = new TaskComment();
        comment.setTask(task);
        comment.setAuthor(author);
        comment.setBody(body);
        comment.setCreatedAt(createdAt);
        commentRepository.save(comment);
    }

    private GithubRepository repository(Workspace workspace, Project project, String owner, String name,
                                        String fullName, String branch, boolean demo, User connectedBy,
                                        Instant connectedAt) {
        GithubRepository repository = new GithubRepository();
        repository.setWorkspace(workspace);
        repository.setProject(project);
        repository.setOwnerLogin(owner);
        repository.setName(name);
        repository.setFullName(fullName);
        repository.setHtmlUrl("https://github.com/" + fullName);
        repository.setDefaultBranch(branch);
        repository.setPrivateRepo(true);
        repository.setDemo(demo);
        repository.setWebhookConfigured(false);
        repository.setConnectedBy(connectedBy);
        repository.setActive(true);
        repository.setCreatedAt(connectedAt);
        return githubRepositoryRepository.save(repository);
    }

    private PullRequest pullRequest(GithubRepository repository, Task task, int number, String title,
                                    PullRequestState state, String author, String head, String base,
                                    boolean draft, Instant openedAt, Instant mergedAt,
                                    int files, int additions, int deletions) {
        PullRequest pr = new PullRequest();
        pr.setRepository(repository);
        pr.setTask(task);
        pr.setNumber(number);
        pr.setTitle(title);
        pr.setState(state);
        pr.setAuthorLogin(author);
        pr.setHeadBranch(head);
        pr.setBaseBranch(base);
        pr.setHtmlUrl(repository.getHtmlUrl() + "/pull/" + number);
        pr.setDraft(draft);
        pr.setOpenedAt(openedAt);
        pr.setMergedAt(mergedAt);
        pr.setChangedFiles(files);
        pr.setAdditions(additions);
        pr.setDeletions(deletions);
        pr.setCreatedAt(openedAt);
        pr.setUpdatedAt(mergedAt == null ? openedAt : mergedAt);
        return pullRequestRepository.save(pr);
    }

    private void branch(Task task, GithubRepository repository, String branchName) {
        if (taskBranchRepository.existsByTaskIdAndBranchNameIgnoreCase(task.getId(), branchName)) {
            return;
        }
        TaskBranch branch = new TaskBranch();
        branch.setTask(task);
        branch.setRepository(repository);
        branch.setBranchName(branchName);
        taskBranchRepository.save(branch);
    }

    private void webhookEvent(String deliveryId, String eventType, String action, String repoFullName,
                              WebhookStatus status, String error, Integer prNumber, Instant at) {
        ObjectNode root = objectMapper.createObjectNode();
        root.put("note", "Seeded DevFlow demo event. This is not a live GitHub delivery.");
        root.put("action", action == null ? "" : action);
        ObjectNode repo = root.putObject("repository");
        repo.put("full_name", repoFullName);
        if (prNumber != null) {
            ObjectNode pr = root.putObject("pull_request");
            pr.put("number", prNumber);
        }
        WebhookEvent event = new WebhookEvent();
        event.setDeliveryId(deliveryId);
        event.setEventType(eventType);
        event.setAction(action);
        event.setRepositoryFullName(repoFullName);
        event.setPayload(root.toString());
        event.setStatus(status);
        event.setErrorMessage(error);
        event.setSimulated(true);
        event.setProcessedAt(at);
        event.setCreatedAt(at);
        webhookEventRepository.save(event);
    }

    private void activity(Workspace workspace, Project project, Task task, User actor, String action,
                          String entityType, Long entityId, String summary, Instant at) {
        ActivityLog log = new ActivityLog();
        log.setWorkspace(workspace);
        log.setProject(project);
        log.setTask(task);
        log.setActor(actor);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setSummary(summary);
        log.setCreatedAt(at);
        activityLogRepository.save(log);
    }

    private void notification(User user, Workspace workspace, NotificationType type, String title, String body,
                              String link, Instant createdAt, Instant readAt) {
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setWorkspace(workspace);
        notification.setType(type);
        notification.setTitle(title);
        notification.setBody(body);
        notification.setLink(link);
        notification.setCreatedAt(createdAt);
        notification.setReadAt(readAt);
        notificationRepository.save(notification);
    }

    private void audit(Workspace workspace, User actor, String eventType, String details, Instant at) {
        AuditLog log = new AuditLog();
        log.setWorkspace(workspace);
        log.setActor(actor);
        log.setEventType(eventType);
        log.setDetails(details);
        log.setIpAddress("127.0.0.1");
        log.setUserAgent("DevFlow demo seeder");
        log.setCreatedAt(at);
        auditLogRepository.save(log);
    }

    private boolean isLocalBaseUrl(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return false;
        }
        try {
            String host = URI.create(baseUrl.trim()).getHost();
            if (host == null) {
                return false;
            }
            String normalized = host.toLowerCase(java.util.Locale.ROOT);
            return "localhost".equals(normalized)
                    || "127.0.0.1".equals(normalized)
                    || "::1".equals(normalized)
                    || "[::1]".equals(normalized)
                    || normalized.endsWith(".localhost");
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
