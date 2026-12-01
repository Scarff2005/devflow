package com.devflow.integration.github;

import com.devflow.config.DevFlowProperties;
import com.devflow.dto.GithubDtos;
import com.devflow.entity.GithubRepository;
import com.devflow.entity.PullRequest;
import com.devflow.entity.WebhookEvent;
import com.devflow.entity.enums.WebhookStatus;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.InvalidWebhookSignatureException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.GithubRepositoryRepository;
import com.devflow.repository.PullRequestRepository;
import com.devflow.repository.WebhookEventRepository;
import com.devflow.service.AccessService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

@Service
public class GithubWebhookService {

    private static final Logger log = LoggerFactory.getLogger(GithubWebhookService.class);
    private static final int MAX_PAYLOAD_BYTES = 1_000_000;

    private final DevFlowProperties properties;
    private final WebhookEventRepository webhookEventRepository;
    private final GithubRepositoryRepository repositoryRepository;
    private final PullRequestRepository pullRequestRepository;
    private final GithubWebhookProcessor processor;
    private final AccessService accessService;
    private final ObjectMapper objectMapper;

    public GithubWebhookService(DevFlowProperties properties,
                                WebhookEventRepository webhookEventRepository,
                                GithubRepositoryRepository repositoryRepository,
                                PullRequestRepository pullRequestRepository,
                                GithubWebhookProcessor processor,
                                AccessService accessService,
                                ObjectMapper objectMapper) {
        this.properties = properties;
        this.webhookEventRepository = webhookEventRepository;
        this.repositoryRepository = repositoryRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.processor = processor;
        this.accessService = accessService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public GithubDtos.WebhookReceipt handle(String eventType, String deliveryId, String signature, byte[] payload) {
        if (!properties.getGithub().isWebhookConfigured()) {
            throw new BusinessRuleException("GITHUB_WEBHOOK_SECRET is not configured on the server.");
        }
        if (payload != null && payload.length > MAX_PAYLOAD_BYTES) {
            throw new BusinessRuleException("GitHub webhook payload is too large.");
        }
        if (!verifySignature(payload, signature, properties.getGithub().getWebhookSecret())) {
            log.warn("Rejected GitHub webhook with an invalid signature (delivery={})", deliveryId);
            throw new InvalidWebhookSignatureException("GitHub webhook signature verification failed.");
        }
        String body = payload == null ? "" : new String(payload, StandardCharsets.UTF_8);
        if (deliveryId == null || deliveryId.isBlank()) {
            throw new BusinessRuleException("X-GitHub-Delivery header is required.");
        }
        if (deliveryId.length() > 80) {
            throw new BusinessRuleException("X-GitHub-Delivery header is invalid.");
        }
        if (eventType == null || eventType.isBlank()) {
            throw new BusinessRuleException("X-GitHub-Event header is required.");
        }

        WebhookEvent event = webhookEventRepository.findByDeliveryId(deliveryId).orElse(null);
        if (event != null && (event.getStatus() == WebhookStatus.PROCESSED
                || event.getStatus() == WebhookStatus.IGNORED)) {
            return new GithubDtos.WebhookReceipt(deliveryId, "DUPLICATE");
        }
        if (event == null) {
            event = new WebhookEvent();
            event.setDeliveryId(deliveryId);
        }
        event.setEventType(truncate(eventType, 60));
        event.setPayload(body);
        event.setSimulated(false);
        event.setStatus(WebhookStatus.RECEIVED);
        event.setProcessedAt(null);
        event.setErrorMessage(null);
        event.setRepositoryFullName(repositoryName(body));
        event.setAction(action(body));
        webhookEventRepository.save(event);

        GithubWebhookProcessor.ProcessResult result = processor.process(event);
        event.setStatus(result.status());
        event.setErrorMessage(result.errorMessage());
        event.setProcessedAt(Instant.now());
        webhookEventRepository.save(event);
        return new GithubDtos.WebhookReceipt(deliveryId, result.status().name());
    }

    @Transactional
    public GithubDtos.WebhookReceipt simulate(Long workspaceId, GithubDtos.DemoEventRequest request) {
        accessService.requireManager(workspaceId);
        if (properties.getGithub().isLive()) {
            throw new BusinessRuleException("Demo events are disabled while GitHub live mode is active.");
        }
        GithubRepository repository = accessService.requireRepository(workspaceId, request.repositoryId());
        if (!repository.isDemo()) {
            throw new BusinessRuleException("This repository is not a demo repository.");
        }
        PullRequest pullRequest = pullRequestRepository
                .findByRepositoryIdAndNumber(repository.getId(), request.number())
                .orElseThrow(() -> new NotFoundException("Demo pull request not found."));

        String action = switch (request.action().toLowerCase(Locale.ROOT)) {
            case "opened" -> "opened";
            case "merged" -> "merged";
            case "closed" -> "closed";
            case "reopened" -> "reopened";
            default -> throw new BusinessRuleException("Demo action must be opened, merged, closed or reopened.");
        };

        ObjectNode root = objectMapper.createObjectNode();
        String githubAction = "merged".equals(action) ? "closed" : action;
        boolean merged = "merged".equals(action);
        root.put("action", githubAction);
        ObjectNode repoNode = root.putObject("repository");
        repoNode.put("full_name", repository.getFullName());
        ObjectNode pr = root.putObject("pull_request");
        pr.put("number", pullRequest.getNumber());
        pr.put("title", pullRequest.getTitle());
        pr.put("state", merged || "closed".equals(action) ? "closed" : "open");
        pr.put("merged", merged);
        pr.put("draft", pullRequest.isDraft());
        pr.put("html_url", pullRequest.getHtmlUrl());
        pr.put("created_at", pullRequest.getOpenedAt() == null
                ? Instant.now().toString() : pullRequest.getOpenedAt().toString());
        pr.put("merged_at", merged ? Instant.now().toString() : null);
        pr.put("changed_files", pullRequest.getChangedFiles());
        pr.put("additions", pullRequest.getAdditions());
        pr.put("deletions", pullRequest.getDeletions());
        pr.putObject("user").put("login", pullRequest.getAuthorLogin() == null
                ? "demo-developer" : pullRequest.getAuthorLogin());
        pr.putObject("head").put("ref", pullRequest.getHeadBranch());
        pr.putObject("base").put("ref", pullRequest.getBaseBranch());
        pr.put("body", "Simulated DevFlow demo event. This is not a live GitHub event.");

        String payload;
        try {
            payload = objectMapper.writeValueAsString(root);
        } catch (Exception ex) {
            throw new IllegalStateException("Could not construct demo webhook payload.", ex);
        }

        WebhookEvent event = new WebhookEvent();
        event.setDeliveryId("demo-" + UUID.randomUUID());
        event.setEventType("pull_request");
        event.setAction(githubAction);
        event.setRepositoryFullName(repository.getFullName());
        event.setPayload(payload);
        event.setSimulated(true);
        event.setStatus(WebhookStatus.RECEIVED);
        webhookEventRepository.save(event);

        GithubWebhookProcessor.ProcessResult result = processor.process(event);
        event.setStatus(result.status());
        event.setErrorMessage(result.errorMessage());
        event.setProcessedAt(Instant.now());
        webhookEventRepository.save(event);
        log.info("Simulated GitHub event {} for {} status={}", event.getDeliveryId(),
                repository.getFullName(), result.status());
        return new GithubDtos.WebhookReceipt(event.getDeliveryId(), result.status().name());
    }

    /**
     * GitHub signs the exact raw body with HMAC-SHA256. Constant-time comparison
     * prevents timing attacks. Missing or malformed signatures fail closed.
     */
    public static boolean verifySignature(String payload, String signature, String secret) {
        return payload != null && verifySignature(payload.getBytes(StandardCharsets.UTF_8), signature, secret);
    }

    public static boolean verifySignature(byte[] payload, String signature, String secret) {
        if (payload == null || signature == null || secret == null || secret.isBlank()) {
            return false;
        }
        if (!signature.startsWith("sha256=")) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = mac.doFinal(payload);
            byte[] provided = HexFormat.of().parseHex(signature.substring("sha256=".length()));
            return java.security.MessageDigest.isEqual(expected, provided);
        } catch (GeneralSecurityException | IllegalArgumentException ex) {
            return false;
        }
    }

    private String repositoryName(String payload) {
        try {
            return objectMapper.readTree(payload).path("repository").path("full_name").asText(null);
        } catch (Exception ex) {
            return null;
        }
    }

    private String action(String payload) {
        try {
            return truncate(objectMapper.readTree(payload).path("action").asText(null), 60);
        } catch (Exception ex) {
            return null;
        }
    }

    private String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
