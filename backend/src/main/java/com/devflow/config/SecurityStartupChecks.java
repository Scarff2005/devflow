package com.devflow.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.net.URI;

/**
 * Non-fatal warnings for configurations that are normal locally but risky on
 * the public internet. Startup never fails here: the operator may be running
 * a deliberately insecure local fixture.
 */
@Component
public class SecurityStartupChecks implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SecurityStartupChecks.class);

    private final DevFlowProperties properties;
    private final Environment environment;

    public SecurityStartupChecks(DevFlowProperties properties, Environment environment) {
        this.properties = properties;
        this.environment = environment;
    }

    @Override
    public void run(ApplicationArguments args) {
        String baseUrl = properties.getPublicBaseUrl();
        boolean https = baseUrl != null && baseUrl.trim().toLowerCase().startsWith("https://");

        if (https && !properties.getSession().isCookieSecure()) {
            log.warn("APP_PUBLIC_BASE_URL is HTTPS but SESSION_COOKIE_SECURE=false. "
                    + "Set SESSION_COOKIE_SECURE=true before exposing DevFlow.");
        }
        if (https && "none".equalsIgnoreCase(environment.getProperty("server.forward-headers-strategy", "none"))) {
            log.warn("HTTPS is configured but server.forward-headers-strategy=none. "
                    + "Set FORWARD_HEADERS_STRATEGY=framework behind a trusted reverse proxy.");
        }
        if (!isLocalHost(baseUrl)
                && Boolean.parseBoolean(environment.getProperty("springdoc.api-docs.enabled", "true"))) {
            log.warn("Swagger/OpenAPI is enabled on a non-local base URL. "
                    + "Set SPRINGDOC_ENABLED=false in a public deployment.");
        }
        if (properties.getGithub().isLive() && !properties.getGithub().isWebhookConfigured()) {
            log.warn("GitHub live mode is active without GITHUB_WEBHOOK_SECRET. "
                    + "Pull request sync works, but inbound webhooks are rejected.");
        }
    }

    private boolean isLocalHost(String baseUrl) {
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
