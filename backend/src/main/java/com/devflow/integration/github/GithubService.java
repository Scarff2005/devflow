package com.devflow.integration.github;

import com.devflow.config.DevFlowProperties;
import com.devflow.dto.GithubDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.entity.GithubRepository;
import com.devflow.entity.Project;
import com.devflow.entity.PullRequest;
import com.devflow.entity.Task;
import com.devflow.entity.TaskBranch;
import com.devflow.entity.User;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.PullRequestState;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.GithubRepositoryRepository;
import com.devflow.repository.PullRequestRepository;
import com.devflow.repository.TaskBranchRepository;
import com.devflow.repository.WebhookEventRepository;
import com.devflow.service.AccessService;
import com.devflow.service.ActivityService;
import com.devflow.service.AuditService;
import com.devflow.service.MapperService;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
public class GithubService {

    private static final List<GithubData.RepositoryData> DEMO_REPOSITORIES = List.of(
            new GithubData.RepositoryData("northstar-labs/devflow-platform", "devflow-platform",
                    "northstar-labs", "https://github.com/northstar-labs/devflow-platform", "main", true),
            new GithubData.RepositoryData("northstar-labs/payments-api", "payments-api",
                    "northstar-labs", "https://github.com/northstar-labs/payments-api", "main", true),
            new GithubData.RepositoryData("northstar-labs/mobile-companion", "mobile-companion",
                    "northstar-labs", "https://github.com/northstar-labs/mobile-companion", "develop", true)
    );

    private final DevFlowProperties properties;
    private final GithubClient githubClient;
    private final GithubRepositoryRepository repositoryRepository;
    private final PullRequestRepository pullRequestRepository;
    private final TaskBranchRepository taskBranchRepository;
    private final WebhookEventRepository webhookEventRepository;
    private final GithubWebhookService webhookService;
    private final AccessService accessService;
    private final ActivityService activityService;
    private final AuditService auditService;
    private final MapperService mapper;

    public GithubService(DevFlowProperties properties,
                         GithubClient githubClient,
                         GithubRepositoryRepository repositoryRepository,
                         PullRequestRepository pullRequestRepository,
                         TaskBranchRepository taskBranchRepository,
                         WebhookEventRepository webhookEventRepository,
                         GithubWebhookService webhookService,
                         AccessService accessService,
                         ActivityService activityService,
                         AuditService auditService,
                         MapperService mapper) {
        this.properties = properties;
        this.githubClient = githubClient;
        this.repositoryRepository = repositoryRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.taskBranchRepository = taskBranchRepository;
        this.webhookEventRepository = webhookEventRepository;
        this.webhookService = webhookService;
        this.accessService = accessService;
        this.activityService = activityService;
        this.auditService = auditService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public GithubDtos.GithubStatusResponse status(Long workspaceId) {
        accessService.requireMember(workspaceId);
        return new GithubDtos.GithubStatusResponse(
                properties.getGithub().isLive() ? "live" : "demo",
                properties.getGithub().isLive(),
                properties.getGithub().getToken() != null && !properties.getGithub().getToken().isBlank(),
                properties.getGithub().isWebhookConfigured(),
                properties.getPublicBaseUrl() + "/api/webhooks/github",
                repositoryRepository.countByWorkspaceIdAndActiveTrue(workspaceId)
        );
    }

    @Transactional(readOnly = true)
    public List<GithubDtos.AvailableRepository> availableRepositories(Long workspaceId) {
        accessService.requireManager(workspaceId);
        List<GithubData.RepositoryData> repositories = properties.getGithub().isLive()
                ? githubClient.listRepositories()
                : DEMO_REPOSITORIES;
        return repositories.stream()
                .sorted(Comparator.comparing(GithubData.RepositoryData::fullName))
                .map(repo -> new GithubDtos.AvailableRepository(
                        repo.fullName(),
                        repo.name(),
                        repo.ownerLogin(),
                        repo.htmlUrl(),
                        repo.defaultBranch(),
                        repo.privateRepo(),
                        repositoryRepository.existsByFullNameIgnoreCase(repo.fullName())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<GithubDtos.RepositoryResponse> repositories(Long workspaceId) {
        accessService.requireMember(workspaceId);
        return repositoryRepository.findAllByWorkspaceIdAndActiveTrueOrderByNameAsc(workspaceId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public GithubDtos.RepositoryDetailResponse detail(Long workspaceId, Long repositoryId) {
        accessService.requireMember(workspaceId);
        GithubRepository repository = accessService.requireRepository(workspaceId, repositoryId);
        List<GithubDtos.PullRequestResponse> pullRequests = pullRequestRepository
                .findAllByRepositoryIdOrderByNumberDesc(repositoryId).stream()
                .map(mapper::pullRequest)
                .toList();
        List<GithubDtos.WebhookEventResponse> events = webhookEventRepository
                .findAllByRepositoryFullNameOrderByCreatedAtDesc(repository.getFullName(),
                        PageRequest.of(0, 20))
                .map(mapper::webhookEvent)
                .getContent();
        return new GithubDtos.RepositoryDetailResponse(toResponse(repository), pullRequests, events);
    }

    @Transactional
    public GithubDtos.RepositoryResponse connect(Long workspaceId, GithubDtos.ConnectRepositoryRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, request.projectId());
        if (project.getStatus() == ProjectStatus.ARCHIVED || project.getStatus() == ProjectStatus.COMPLETED) {
            throw new BusinessRuleException(
                    "A repository cannot be connected to an archived or completed project.");
        }
        String fullName = request.fullName().trim();
        if (repositoryRepository.existsByFullNameIgnoreCase(fullName)) {
            throw new ConflictException("This repository is already connected to DevFlow.");
        }

        boolean live = properties.getGithub().isLive();
        GithubData.RepositoryData data = live
                ? githubClient.getRepository(fullName)
                : demoRepository(fullName);

        GithubRepository repository = new GithubRepository();
        repository.setWorkspace(project.getWorkspace());
        repository.setProject(project);
        repository.setOwnerLogin(data.ownerLogin());
        repository.setName(data.name());
        repository.setFullName(data.fullName());
        repository.setHtmlUrl(data.htmlUrl());
        repository.setDefaultBranch(data.defaultBranch());
        repository.setPrivateRepo(data.privateRepo());
        repository.setDemo(!live);
        repository.setConnectedBy(actor.getUser());
        repository.setActive(true);
        repository.setWebhookConfigured(false);
        repositoryRepository.saveAndFlush(repository);

        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "REPOSITORY_CONNECTED", "REPOSITORY", repository.getId(),
                actor.getUser().getDisplayName() + " connected " + repository.getFullName());
        auditService.record(project.getWorkspace(), actor.getUser(), "REPOSITORY_CONNECTED",
                repository.getFullName() + (live ? " (live)" : " (demo)"));
        return toResponse(repository);
    }

    @Transactional
    public GithubDtos.RepositoryResponse configureWebhook(Long workspaceId, Long repositoryId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        GithubRepository repository = accessService.requireRepository(workspaceId, repositoryId);
        if (repository.isDemo() || !properties.getGithub().isLive()) {
            throw new BusinessRuleException("Webhook registration requires live GitHub mode.");
        }
        if (!properties.getGithub().isWebhookConfigured()) {
            throw new BusinessRuleException("Set GITHUB_WEBHOOK_SECRET before registering a webhook.");
        }
        String baseUrl = properties.getPublicBaseUrl();
        if (baseUrl.contains("localhost") || baseUrl.contains("127.0.0.1")) {
            throw new BusinessRuleException(
                    "GitHub cannot reach localhost. Set APP_PUBLIC_BASE_URL to a public tunnel URL such as ngrok.");
        }
        if (repository.getWebhookId() != null) {
            githubClient.deleteWebhook(repository.getFullName(), repository.getWebhookId());
        }
        long hookId = githubClient.createWebhook(repository.getFullName(),
                baseUrl + "/api/webhooks/github", properties.getGithub().getWebhookSecret());
        repository.setWebhookId(hookId);
        repository.setWebhookConfigured(true);
        auditService.record(repository.getWorkspace(), actor.getUser(), "GITHUB_WEBHOOK_CONFIGURED",
                repository.getFullName() + " hook " + hookId);
        return toResponse(repository);
    }

    @Transactional
    public void disconnect(Long workspaceId, Long repositoryId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        GithubRepository repository = accessService.requireRepository(workspaceId, repositoryId);
        if (repository.getWebhookId() != null && properties.getGithub().isLive()) {
            githubClient.deleteWebhook(repository.getFullName(), repository.getWebhookId());
        }
        repository.setActive(false);
        repository.setWebhookConfigured(false);
        auditService.record(repository.getWorkspace(), actor.getUser(), "REPOSITORY_DISCONNECTED",
                repository.getFullName());
    }

    @Transactional
    public int sync(Long workspaceId, Long repositoryId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        GithubRepository repository = accessService.requireRepository(workspaceId, repositoryId);
        if (!properties.getGithub().isLive() || repository.isDemo()) {
            throw new BusinessRuleException("Synchronisation is available in live GitHub mode only.");
        }
        List<GithubData.PullRequestData> pullRequests = githubClient.listPullRequests(repository.getFullName());
        int changed = 0;
        for (GithubData.PullRequestData data : pullRequests) {
            PullRequest pullRequest = pullRequestRepository
                    .findByRepositoryIdAndNumber(repository.getId(), data.number())
                    .orElseGet(PullRequest::new);
            pullRequest.setRepository(repository);
            apply(pullRequest, data);
            pullRequestRepository.save(pullRequest);
            changed++;
        }
        auditService.record(repository.getWorkspace(), actor.getUser(), "GITHUB_SYNC",
                repository.getFullName() + " pull requests synced: " + changed);
        return changed;
    }

    @Transactional
    public TaskDtos.BranchResponse linkBranch(Long workspaceId, Long projectId, Long taskId,
                                              GithubDtos.LinkBranchRequest request) {
        WorkspaceMember actor = accessService.requireMember(workspaceId);
        Task task = accessService.requireTask(workspaceId, projectId, taskId);
        GithubRepository repository = accessService.requireRepository(workspaceId, request.repositoryId());
        if (!repository.getProject().getId().equals(projectId)) {
            throw new BusinessRuleException("The repository is connected to a different project.");
        }
        String branchName = request.branchName().trim();
        if (taskBranchRepository.existsByTaskIdAndBranchNameIgnoreCase(taskId, branchName)) {
            throw new ConflictException("This branch is already linked to the task.");
        }
        TaskBranch branch = new TaskBranch();
        branch.setTask(task);
        branch.setRepository(repository);
        branch.setBranchName(branchName);
        taskBranchRepository.saveAndFlush(branch);
        activityService.record(task.getProject().getWorkspace(), task.getProject(), task, actor.getUser(),
                "BRANCH_LINKED", "TASK", task.getId(),
                actor.getUser().getDisplayName() + " linked branch " + branchName + " to " + task.getTaskKey());
        return mapper.branch(branch);
    }

    @Transactional
    public void unlinkBranch(Long workspaceId, Long projectId, Long taskId, Long branchId) {
        WorkspaceMember actor = accessService.requireMember(workspaceId);
        Task task = accessService.requireTask(workspaceId, projectId, taskId);
        TaskBranch branch = taskBranchRepository.findByIdAndTaskId(branchId, taskId)
                .orElseThrow(() -> new NotFoundException("Branch link not found."));
        taskBranchRepository.delete(branch);
        activityService.record(task.getProject().getWorkspace(), task.getProject(), task, actor.getUser(),
                "BRANCH_UNLINKED", "TASK", task.getId(),
                actor.getUser().getDisplayName() + " unlinked branch " + branch.getBranchName());
    }

    @Transactional
    public GithubDtos.PullRequestResponse linkPullRequest(Long workspaceId, Long projectId, Long taskId,
                                                          GithubDtos.LinkPullRequestRequest request) {
        WorkspaceMember actor = accessService.requireMember(workspaceId);
        Task task = accessService.requireTask(workspaceId, projectId, taskId);
        GithubRepository repository = accessService.requireRepository(workspaceId, request.repositoryId());
        if (!repository.getProject().getId().equals(projectId)) {
            throw new BusinessRuleException("The repository is connected to a different project.");
        }
        PullRequest pullRequest = pullRequestRepository
                .findByRepositoryIdAndNumber(repository.getId(), request.number())
                .orElse(null);
        if (pullRequest == null) {
            if (!properties.getGithub().isLive() || repository.isDemo()) {
                throw new BusinessRuleException("That pull request is not part of the demo dataset.");
            }
            GithubData.PullRequestData data = githubClient.getPullRequest(repository.getFullName(), request.number());
            pullRequest = new PullRequest();
            pullRequest.setRepository(repository);
            apply(pullRequest, data);
        }
        if (pullRequest.getTask() != null && !pullRequest.getTask().getId().equals(taskId)) {
            throw new ConflictException("This pull request is already linked to "
                    + pullRequest.getTask().getTaskKey() + ".");
        }
        pullRequest.setTask(task);
        pullRequestRepository.saveAndFlush(pullRequest);
        if (pullRequest.getHeadBranch() != null
                && !taskBranchRepository.existsByTaskIdAndBranchNameIgnoreCase(taskId, pullRequest.getHeadBranch())) {
            TaskBranch branch = new TaskBranch();
            branch.setTask(task);
            branch.setRepository(repository);
            branch.setBranchName(pullRequest.getHeadBranch());
            taskBranchRepository.save(branch);
        }
        activityService.record(task.getProject().getWorkspace(), task.getProject(), task, actor.getUser(),
                "PULL_REQUEST_LINKED", "TASK", task.getId(),
                actor.getUser().getDisplayName() + " linked pull request #" + pullRequest.getNumber()
                        + " to " + task.getTaskKey());
        auditService.record(task.getProject().getWorkspace(), actor.getUser(), "PULL_REQUEST_LINKED",
                repository.getFullName() + " #" + pullRequest.getNumber() + " -> " + task.getTaskKey());
        return mapper.pullRequest(pullRequest);
    }

    @Transactional(readOnly = true)
    public List<GithubDtos.PullRequestResponse> projectPullRequests(Long workspaceId, Long projectId) {
        accessService.requireProject(workspaceId, projectId);
        return pullRequestRepository.findAllByRepositoryProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .map(mapper::pullRequest)
                .toList();
    }

    @Transactional
    public GithubDtos.WebhookReceipt demoEvent(Long workspaceId, GithubDtos.DemoEventRequest request) {
        return webhookService.simulate(workspaceId, request);
    }

    private void apply(PullRequest pullRequest, GithubData.PullRequestData data) {
        PullRequestState state = data.mergedAt() != null
                ? PullRequestState.MERGED
                : ("closed".equalsIgnoreCase(data.state()) ? PullRequestState.CLOSED : PullRequestState.OPEN);
        pullRequest.setNumber(data.number());
        pullRequest.setTitle(data.title());
        pullRequest.setState(state);
        pullRequest.setAuthorLogin(data.authorLogin());
        pullRequest.setHeadBranch(data.headBranch());
        pullRequest.setBaseBranch(data.baseBranch());
        pullRequest.setHtmlUrl(data.htmlUrl());
        pullRequest.setDraft(data.draft());
        pullRequest.setOpenedAt(data.openedAt());
        pullRequest.setMergedAt(data.mergedAt());
        pullRequest.setChangedFiles(data.changedFiles());
        pullRequest.setAdditions(data.additions());
        pullRequest.setDeletions(data.deletions());
    }

    private GithubDtos.RepositoryResponse toResponse(GithubRepository repository) {
        long open = pullRequestRepository.countByRepositoryIdAndState(repository.getId(), PullRequestState.OPEN);
        return mapper.repository(repository, open);
    }

    private GithubData.RepositoryData demoRepository(String fullName) {
        return DEMO_REPOSITORIES.stream()
                .filter(repo -> repo.fullName().equalsIgnoreCase(fullName.trim()))
                .findFirst()
                .orElseThrow(() -> new BusinessRuleException(
                        "Demo mode supports only the sample repositories shown in the connect dialog."));
    }
}
