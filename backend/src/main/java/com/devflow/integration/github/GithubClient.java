package com.devflow.integration.github;

import com.devflow.config.DevFlowProperties;
import com.devflow.exception.IntegrationException;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Thin wrapper around the GitHub REST API. The token is only ever sent in the
 * Authorization header and is never logged or exposed to the frontend.
 */
@Component
public class GithubClient {

    private static final Logger log = LoggerFactory.getLogger(GithubClient.class);

    private final DevFlowProperties properties;
    private final RestClient client;

    public GithubClient(DevFlowProperties properties, RestClient.Builder builder) {
        this.properties = properties;
        RestClient.Builder configured = builder
                .baseUrl(properties.getGithub().getApiBaseUrl())
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .defaultHeader("User-Agent", "DevFlow");
        if (properties.getGithub().getToken() != null && !properties.getGithub().getToken().isBlank()) {
            configured.defaultHeader("Authorization", "Bearer " + properties.getGithub().getToken());
        }
        this.client = configured.build();
    }

    public boolean isConfigured() {
        return properties.getGithub().isLive();
    }

    public List<GithubData.RepositoryData> listRepositories() {
        try {
            JsonNode response = client.get()
                    .uri("/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member")
                    .retrieve()
                    .body(JsonNode.class);
            List<GithubData.RepositoryData> repositories = new ArrayList<>();
            if (response != null && response.isArray()) {
                for (JsonNode node : response) {
                    repositories.add(toRepository(node));
                }
            }
            return repositories;
        } catch (RestClientException ex) {
            throw new IntegrationException(friendlyError("GitHub repository list could not be loaded", ex), ex);
        }
    }

    public GithubData.RepositoryData getRepository(String fullName) {
        String[] parts = split(fullName);
        try {
            JsonNode node = client.get()
                    .uri("/repos/{owner}/{repo}", parts[0], parts[1])
                    .retrieve()
                    .body(JsonNode.class);
            if (node == null) {
                throw new IntegrationException("GitHub returned an empty repository response.");
            }
            return toRepository(node);
        } catch (RestClientException ex) {
            throw new IntegrationException(friendlyError("GitHub repository could not be loaded", ex), ex);
        }
    }

    public List<GithubData.PullRequestData> listPullRequests(String fullName) {
        String[] parts = split(fullName);
        try {
            JsonNode response = client.get()
                    .uri("/repos/{owner}/{repo}/pulls?state=all&sort=updated&direction=desc&per_page=50",
                            parts[0], parts[1])
                    .retrieve()
                    .body(JsonNode.class);
            List<GithubData.PullRequestData> pullRequests = new ArrayList<>();
            if (response != null && response.isArray()) {
                for (JsonNode node : response) {
                    pullRequests.add(toPullRequest(node));
                }
            }
            return pullRequests;
        } catch (RestClientException ex) {
            throw new IntegrationException(friendlyError("GitHub pull requests could not be loaded", ex), ex);
        }
    }

    public GithubData.PullRequestData getPullRequest(String fullName, int number) {
        String[] parts = split(fullName);
        try {
            JsonNode node = client.get()
                    .uri("/repos/{owner}/{repo}/pulls/{number}", parts[0], parts[1], number)
                    .retrieve()
                    .body(JsonNode.class);
            if (node == null) {
                throw new IntegrationException("GitHub returned an empty pull request response.");
            }
            return toPullRequest(node);
        } catch (RestClientException ex) {
            throw new IntegrationException(friendlyError("GitHub pull request could not be loaded", ex), ex);
        }
    }

    public long createWebhook(String fullName, String callbackUrl, String secret) {
        String[] parts = split(fullName);
        Map<String, Object> body = Map.of(
                "name", "web",
                "active", true,
                "events", List.of("pull_request"),
                "config", Map.of(
                        "url", callbackUrl,
                        "content_type", "json",
                        "secret", secret,
                        "insecure_ssl", "0"
                )
        );
        try {
            JsonNode node = client.post()
                    .uri("/repos/{owner}/{repo}/hooks", parts[0], parts[1])
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
            if (node == null || !node.has("id")) {
                throw new IntegrationException("GitHub did not return a webhook id.");
            }
            return node.get("id").asLong();
        } catch (RestClientException ex) {
            throw new IntegrationException(friendlyError("The GitHub webhook could not be created", ex), ex);
        }
    }

    public void deleteWebhook(String fullName, long webhookId) {
        String[] parts = split(fullName);
        try {
            client.delete()
                    .uri("/repos/{owner}/{repo}/hooks/{hookId}", parts[0], parts[1], webhookId)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException ex) {
            log.warn("Could not delete GitHub webhook {} on {}: {}", webhookId, fullName, ex.getMessage());
        }
    }

    private GithubData.RepositoryData toRepository(JsonNode node) {
        return new GithubData.RepositoryData(
                node.path("full_name").asText(),
                node.path("name").asText(),
                node.path("owner").path("login").asText(),
                node.path("html_url").asText(),
                node.path("default_branch").asText("main"),
                node.path("private").asBoolean(false)
        );
    }

    private GithubData.PullRequestData toPullRequest(JsonNode node) {
        return new GithubData.PullRequestData(
                node.path("number").asInt(),
                node.path("title").asText("Untitled pull request"),
                node.path("state").asText("open"),
                node.path("user").path("login").asText(null),
                node.path("head").path("ref").asText(null),
                node.path("base").path("ref").asText(null),
                node.path("html_url").asText(null),
                node.path("draft").asBoolean(false),
                parseInstant(node.path("created_at").asText(null)),
                parseInstant(node.path("merged_at").asText(null)),
                parseInstant(node.path("updated_at").asText(null)),
                intOrNull(node, "changed_files"),
                intOrNull(node, "additions"),
                intOrNull(node, "deletions")
        );
    }

    private Integer intOrNull(JsonNode node, String field) {
        return node.has(field) && !node.get(field).isNull() ? node.get(field).asInt() : null;
    }

    private Instant parseInstant(String value) {
        if (value == null || value.isBlank() || "null".equals(value)) {
            return null;
        }
        try {
            return Instant.parse(value);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private String[] split(String fullName) {
        if (fullName == null || fullName.indexOf('/') <= 0 || fullName.indexOf('/') == fullName.length() - 1) {
            throw new IntegrationException("Repository must use the owner/name format.");
        }
        int slash = fullName.indexOf('/');
        return new String[]{fullName.substring(0, slash), fullName.substring(slash + 1)};
    }

    private String friendlyError(String prefix, RestClientException ex) {
        rootCause(ex);
        return prefix + ". Check the GitHub token, repository access and network connection.";
    }

    private void rootCause(RestClientException ex) {
        // Keep the exception cause for logs without including headers or tokens.
        log.warn("GitHub API call failed: {}", ex.getMessage());
    }
}
