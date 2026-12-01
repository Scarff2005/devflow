package com.devflow.controller;

import com.devflow.dto.GithubDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.dto.common.MessageResponse;
import com.devflow.integration.github.GithubService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
public class GithubController {

    private final GithubService githubService;

    public GithubController(GithubService githubService) {
        this.githubService = githubService;
    }

    @GetMapping("/github/status")
    public GithubDtos.GithubStatusResponse status(@PathVariable Long workspaceId) {
        return githubService.status(workspaceId);
    }

    @GetMapping("/github/available-repositories")
    public List<GithubDtos.AvailableRepository> availableRepositories(@PathVariable Long workspaceId) {
        return githubService.availableRepositories(workspaceId);
    }

    @GetMapping("/repositories")
    public List<GithubDtos.RepositoryResponse> repositories(@PathVariable Long workspaceId) {
        return githubService.repositories(workspaceId);
    }

    @PostMapping("/repositories")
    public ResponseEntity<GithubDtos.RepositoryResponse> connect(
            @PathVariable Long workspaceId,
            @Valid @RequestBody GithubDtos.ConnectRepositoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(githubService.connect(workspaceId, request));
    }

    @GetMapping("/repositories/{repositoryId}")
    public GithubDtos.RepositoryDetailResponse detail(@PathVariable Long workspaceId,
                                                       @PathVariable Long repositoryId) {
        return githubService.detail(workspaceId, repositoryId);
    }

    @DeleteMapping("/repositories/{repositoryId}")
    public ResponseEntity<Void> disconnect(@PathVariable Long workspaceId,
                                           @PathVariable Long repositoryId) {
        githubService.disconnect(workspaceId, repositoryId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/repositories/{repositoryId}/webhook")
    public GithubDtos.RepositoryResponse configureWebhook(@PathVariable Long workspaceId,
                                                          @PathVariable Long repositoryId) {
        return githubService.configureWebhook(workspaceId, repositoryId);
    }

    @PostMapping("/repositories/{repositoryId}/sync")
    public MessageResponse sync(@PathVariable Long workspaceId, @PathVariable Long repositoryId) {
        int count = githubService.sync(workspaceId, repositoryId);
        return new MessageResponse("Synchronised " + count + " pull request(s) from GitHub.");
    }

    @GetMapping("/projects/{projectId}/pull-requests")
    public List<GithubDtos.PullRequestResponse> projectPullRequests(@PathVariable Long workspaceId,
                                                                    @PathVariable Long projectId) {
        return githubService.projectPullRequests(workspaceId, projectId);
    }

    @PostMapping("/projects/{projectId}/tasks/{taskId}/branches")
    public ResponseEntity<TaskDtos.BranchResponse> linkBranch(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @PathVariable Long taskId,
            @Valid @RequestBody GithubDtos.LinkBranchRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(githubService.linkBranch(workspaceId, projectId, taskId, request));
    }

    @DeleteMapping("/projects/{projectId}/tasks/{taskId}/branches/{branchId}")
    public ResponseEntity<Void> unlinkBranch(@PathVariable Long workspaceId,
                                             @PathVariable Long projectId,
                                             @PathVariable Long taskId,
                                             @PathVariable Long branchId) {
        githubService.unlinkBranch(workspaceId, projectId, taskId, branchId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/projects/{projectId}/tasks/{taskId}/pull-requests")
    public GithubDtos.PullRequestResponse linkPullRequest(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @PathVariable Long taskId,
            @Valid @RequestBody GithubDtos.LinkPullRequestRequest request) {
        return githubService.linkPullRequest(workspaceId, projectId, taskId, request);
    }

    @PostMapping("/github/demo-events")
    public ResponseEntity<GithubDtos.WebhookReceipt> demoEvent(
            @PathVariable Long workspaceId,
            @Valid @RequestBody GithubDtos.DemoEventRequest request) {
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(githubService.demoEvent(workspaceId, request));
    }
}
