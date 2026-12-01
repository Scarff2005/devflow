package com.devflow.dto;

import com.devflow.entity.enums.PullRequestState;
import com.devflow.entity.enums.WebhookStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class GithubDtos {

    private GithubDtos() {
    }

    public record GithubStatusResponse(
            String mode,
            boolean live,
            boolean tokenConfigured,
            boolean webhookSecretConfigured,
            String webhookUrl,
            long repositoryCount
    ) {
    }

    public record AvailableRepository(
            String fullName,
            String name,
            String ownerLogin,
            String htmlUrl,
            String defaultBranch,
            boolean privateRepo,
            boolean connected
    ) {
    }

    public record ConnectRepositoryRequest(
            @NotNull(message = "Project is required.")
            Long projectId,

            @NotBlank(message = "Repository is required.")
            @Size(max = 241)
            @Pattern(regexp = "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$",
                    message = "Repository must use the owner/name format.")
            String fullName
    ) {
    }

    public record RepositoryResponse(
            Long id,
            Long projectId,
            String projectKey,
            String projectName,
            String ownerLogin,
            String name,
            String fullName,
            String htmlUrl,
            String defaultBranch,
            boolean privateRepo,
            boolean webhookConfigured,
            boolean demo,
            String connectedByName,
            boolean active,
            long openPullRequests,
            Instant createdAt
    ) {
    }

    public record PullRequestResponse(
            Long id,
            Long repositoryId,
            String repositoryFullName,
            Long taskId,
            String taskKey,
            int number,
            String title,
            PullRequestState state,
            String authorLogin,
            String headBranch,
            String baseBranch,
            String htmlUrl,
            boolean draft,
            Instant mergedAt,
            Instant openedAt,
            Integer changedFiles,
            Integer additions,
            Integer deletions,
            Instant updatedAt
    ) {
    }

    public record WebhookEventResponse(
            Long id,
            String deliveryId,
            String eventType,
            String action,
            String repositoryFullName,
            WebhookStatus status,
            boolean simulated,
            String errorMessage,
            Instant processedAt,
            Instant createdAt
    ) {
    }

    public record LinkPullRequestRequest(
            @NotNull(message = "Repository is required.")
            Long repositoryId,

            @NotNull(message = "Pull request number is required.")
            @Positive(message = "Pull request number must be positive.")
            @Max(value = 1_000_000, message = "Pull request number is too large.")
            Integer number
    ) {
    }

    public record LinkBranchRequest(
            @NotNull(message = "Repository is required.")
            Long repositoryId,

            @NotBlank(message = "Branch name is required.")
            @Size(max = 240, message = "Branch name is too long.")
            @Pattern(regexp = "^[A-Za-z0-9._/-]+$",
                    message = "Branch name contains unsupported characters.")
            String branchName
    ) {
    }

    public record DemoEventRequest(
            @NotNull(message = "Repository is required.")
            Long repositoryId,

            @NotNull(message = "Pull request number is required.")
            @Positive(message = "Pull request number must be positive.")
            @Max(value = 1_000_000, message = "Pull request number is too large.")
            Integer number,

            @NotBlank(message = "Action is required.")
            @Size(max = 20, message = "Action is too long.")
            String action
    ) {
    }

    public record RepositoryDetailResponse(
            RepositoryResponse repository,
            List<PullRequestResponse> pullRequests,
            List<WebhookEventResponse> recentEvents
    ) {
    }

    public record WebhookReceipt(String deliveryId, String status) {
    }
}
