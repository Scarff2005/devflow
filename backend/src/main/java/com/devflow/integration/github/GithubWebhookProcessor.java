package com.devflow.integration.github;

import com.devflow.entity.GithubRepository;
import com.devflow.entity.PullRequest;
import com.devflow.entity.Task;
import com.devflow.entity.TaskBranch;
import com.devflow.entity.User;
import com.devflow.entity.WebhookEvent;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.PullRequestState;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.WebhookStatus;
import com.devflow.repository.GithubRepositoryRepository;
import com.devflow.repository.PullRequestRepository;
import com.devflow.repository.TaskBranchRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.service.ActivityService;
import com.devflow.service.AuditService;
import com.devflow.service.NotificationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class GithubWebhookProcessor {

    private static final Logger log = LoggerFactory.getLogger(GithubWebhookProcessor.class);
    private static final Set<String> HANDLED_ACTIONS = Set.of(
            "opened", "reopened", "edited", "synchronize", "closed",
            "ready_for_review", "converted_to_draft"
    );
    private static final Pattern TASK_KEY = Pattern.compile("\\b([A-Z][A-Z0-9]{1,9})-(\\d+)\\b");

    private final GithubRepositoryRepository repositoryRepository;
    private final PullRequestRepository pullRequestRepository;
    private final TaskRepository taskRepository;
    private final TaskBranchRepository taskBranchRepository;
    private final ActivityService activityService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public GithubWebhookProcessor(GithubRepositoryRepository repositoryRepository,
                                  PullRequestRepository pullRequestRepository,
                                  TaskRepository taskRepository,
                                  TaskBranchRepository taskBranchRepository,
                                  ActivityService activityService,
                                  NotificationService notificationService,
                                  AuditService auditService,
                                  ObjectMapper objectMapper) {
        this.repositoryRepository = repositoryRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.taskRepository = taskRepository;
        this.taskBranchRepository = taskBranchRepository;
        this.activityService = activityService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public record ProcessResult(WebhookStatus status, String errorMessage) {
        static ProcessResult processed() {
            return new ProcessResult(WebhookStatus.PROCESSED, null);
        }

        static ProcessResult ignored(String reason) {
            return new ProcessResult(WebhookStatus.IGNORED, reason);
        }
    }

    @Transactional
    public ProcessResult process(WebhookEvent event) {
        try {
            JsonNode root = objectMapper.readTree(event.getPayload());
            if (!"pull_request".equals(event.getEventType())) {
                return ProcessResult.ignored("Only pull_request events are processed.");
            }
            String action = root.path("action").asText("");
            if (!HANDLED_ACTIONS.contains(action)) {
                return ProcessResult.ignored("Pull request action '" + action + "' is not handled.");
            }
            String fullName = root.path("repository").path("full_name").asText("");
            Optional<GithubRepository> repositoryOpt = repositoryRepository
                    .findByFullNameIgnoreCaseAndActiveTrue(fullName);
            if (repositoryOpt.isEmpty()) {
                return ProcessResult.ignored("Repository '" + fullName + "' is not connected to DevFlow.");
            }
            GithubRepository repository = repositoryOpt.get();
            JsonNode prNode = root.path("pull_request");
            if (prNode.isMissingNode()) {
                return ProcessResult.ignored("Payload does not contain a pull_request object.");
            }

            int number = prNode.path("number").asInt();
            PullRequest pullRequest = pullRequestRepository
                    .findByRepositoryIdAndNumber(repository.getId(), number)
                    .orElseGet(PullRequest::new);
            boolean isNew = pullRequest.getId() == null;
            boolean wasMerged = pullRequest.getState() == PullRequestState.MERGED;
            boolean merged = prNode.path("merged").asBoolean(false);
            String state = prNode.path("state").asText("open");
            PullRequestState newState = merged ? PullRequestState.MERGED
                    : ("closed".equalsIgnoreCase(state) ? PullRequestState.CLOSED : PullRequestState.OPEN);

            pullRequest.setRepository(repository);
            pullRequest.setNumber(number);
            pullRequest.setTitle(prNode.path("title").asText("Untitled pull request"));
            pullRequest.setState(newState);
            pullRequest.setAuthorLogin(prNode.path("user").path("login").asText(null));
            pullRequest.setHeadBranch(prNode.path("head").path("ref").asText(null));
            pullRequest.setBaseBranch(prNode.path("base").path("ref").asText(null));
            pullRequest.setHtmlUrl(prNode.path("html_url").asText(null));
            pullRequest.setDraft(prNode.path("draft").asBoolean(false));
            pullRequest.setOpenedAt(instant(prNode.path("created_at").asText(null)));
            pullRequest.setMergedAt(instant(prNode.path("merged_at").asText(null)));
            pullRequest.setChangedFiles(integer(prNode, "changed_files"));
            pullRequest.setAdditions(integer(prNode, "additions"));
            pullRequest.setDeletions(integer(prNode, "deletions"));

            Task task = pullRequest.getTask();
            if (task == null) {
                task = findTask(repository, prNode);
                if (task != null) {
                    pullRequest.setTask(task);
                    linkBranch(repository, task, pullRequest.getHeadBranch());
                    activityService.record(repository.getWorkspace(), repository.getProject(), task, null,
                            "TASK_PR_LINKED", "TASK", task.getId(),
                            "Pull request #" + number + " was linked to " + task.getTaskKey());
                }
            }
            pullRequestRepository.saveAndFlush(pullRequest);

            String summary = "GitHub pull request #" + number + " " + action;
            String activityAction = isNew ? "PULL_REQUEST_OPENED"
                    : (merged && !wasMerged ? "PULL_REQUEST_MERGED"
                    : (newState == PullRequestState.CLOSED ? "PULL_REQUEST_CLOSED" : "PULL_REQUEST_UPDATED"));
            activityService.record(repository.getWorkspace(), repository.getProject(), task, null,
                    activityAction, "PULL_REQUEST", pullRequest.getId(), summary);

            if (merged && !wasMerged && task != null && !task.isArchived()) {
                if (task.getStatus() != TaskStatus.DONE) {
                    task.setStatus(TaskStatus.DONE);
                    task.setCompletedAt(Instant.now());
                    activityService.record(repository.getWorkspace(), repository.getProject(), task, null,
                            "TASK_COMPLETED_BY_PR", "TASK", task.getId(),
                            task.getTaskKey() + " was completed by merged pull request #" + number);
                    notifyTaskPeople(repository, task, number);
                    auditService.record(repository.getWorkspace(), null, "GITHUB_PR_MERGED",
                            repository.getFullName() + " #" + number + " completed " + task.getTaskKey());
                }
            }
            log.info("Processed GitHub webhook {} #{} action={} simulated={}",
                    repository.getFullName(), number, action, event.isSimulated());
            return ProcessResult.processed();
        } catch (Exception ex) {
            log.error("Failed to process GitHub webhook {}", event.getDeliveryId(), ex);
            // Do not persist raw exception text: it may contain SQL, file paths
            // or other internal detail that workspace members can read.
            return new ProcessResult(WebhookStatus.FAILED,
                    "Event processing failed. Check the server log with this delivery id.");
        }
    }

    private Task findTask(GithubRepository repository, JsonNode prNode) {
        String searchable = String.join(" ",
                prNode.path("title").asText(""),
                prNode.path("head").path("ref").asText(""),
                prNode.path("body").asText(""));
        Matcher matcher = TASK_KEY.matcher(searchable);
        while (matcher.find()) {
            String key = matcher.group(1) + "-" + matcher.group(2);
            Optional<Task> task = taskRepository
                    .findByProjectIdAndTaskKeyIgnoreCase(repository.getProject().getId(), key);
            if (task.isPresent()) {
                return task.get();
            }
        }
        return null;
    }

    private void linkBranch(GithubRepository repository, Task task, String branchName) {
        if (branchName == null || branchName.isBlank()) {
            return;
        }
        if (!taskBranchRepository.existsByTaskIdAndBranchNameIgnoreCase(task.getId(), branchName)) {
            TaskBranch branch = new TaskBranch();
            branch.setTask(task);
            branch.setRepository(repository);
            branch.setBranchName(branchName);
            taskBranchRepository.save(branch);
        }
    }

    private void notifyTaskPeople(GithubRepository repository, Task task, int number) {
        Set<Long> notified = new HashSet<>();
        String link = "/w/" + repository.getWorkspace().getId() + "/projects/"
                + repository.getProject().getId() + "/tasks/" + task.getId();
        for (User user : new User[]{task.getAssignee(), task.getReporter()}) {
            if (user != null && notified.add(user.getId())) {
                notificationService.notifyUser(user, repository.getWorkspace(), NotificationType.PULL_REQUEST_MERGED,
                        task.getTaskKey() + " completed by pull request #" + number,
                        "The merged pull request completed this task.",
                        link);
            }
        }
    }

    private Instant instant(String value) {
        if (value == null || value.isBlank() || "null".equals(value)) {
            return null;
        }
        try {
            return Instant.parse(value);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private Integer integer(JsonNode node, String field) {
        return node.has(field) && !node.get(field).isNull() ? node.get(field).asInt() : null;
    }

}
