package com.devflow.integration.github;

import java.time.Instant;

public final class GithubData {

    private GithubData() {
    }

    public record RepositoryData(
            String fullName,
            String name,
            String ownerLogin,
            String htmlUrl,
            String defaultBranch,
            boolean privateRepo
    ) {
    }

    public record PullRequestData(
            int number,
            String title,
            String state,
            String authorLogin,
            String headBranch,
            String baseBranch,
            String htmlUrl,
            boolean draft,
            Instant openedAt,
            Instant mergedAt,
            Instant updatedAt,
            Integer changedFiles,
            Integer additions,
            Integer deletions
    ) {
    }
}
