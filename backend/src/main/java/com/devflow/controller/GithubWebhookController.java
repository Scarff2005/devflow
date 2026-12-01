package com.devflow.controller;

import com.devflow.dto.GithubDtos;
import com.devflow.integration.github.GithubWebhookService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/webhooks/github")
public class GithubWebhookController {

    private final GithubWebhookService webhookService;

    public GithubWebhookController(GithubWebhookService webhookService) {
        this.webhookService = webhookService;
    }

    @PostMapping
    public ResponseEntity<GithubDtos.WebhookReceipt> receive(
            @RequestHeader(value = "X-GitHub-Event", required = false) String eventType,
            @RequestHeader(value = "X-GitHub-Delivery", required = false) String deliveryId,
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String signature,
            @RequestBody String payload) {
        GithubDtos.WebhookReceipt receipt = webhookService.handle(eventType, deliveryId, signature, payload);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(receipt);
    }
}
