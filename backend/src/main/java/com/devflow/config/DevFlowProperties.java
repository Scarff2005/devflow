package com.devflow.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.ArrayList;
import java.util.List;

@ConfigurationProperties(prefix = "devflow")
public class DevFlowProperties {

    private boolean seedDemo = true;
    private String publicBaseUrl = "http://localhost:8080";
    private String frontendBaseUrl = "http://localhost:5173";
    private final Cors cors = new Cors();
    private final Session session = new Session();
    private final Security security = new Security();
    private final Demo demo = new Demo();
    private final Github github = new Github();

    public boolean isSeedDemo() {
        return seedDemo;
    }

    public void setSeedDemo(boolean seedDemo) {
        this.seedDemo = seedDemo;
    }

    public String getPublicBaseUrl() {
        return publicBaseUrl;
    }

    public void setPublicBaseUrl(String publicBaseUrl) {
        this.publicBaseUrl = publicBaseUrl;
    }

    public String getFrontendBaseUrl() {
        return frontendBaseUrl;
    }

    public void setFrontendBaseUrl(String frontendBaseUrl) {
        this.frontendBaseUrl = frontendBaseUrl;
    }

    public Cors getCors() {
        return cors;
    }

    public Session getSession() {
        return session;
    }

    public Security getSecurity() {
        return security;
    }

    public Demo getDemo() {
        return demo;
    }

    public Github getGithub() {
        return github;
    }

    public static class Cors {
        private List<String> allowedOrigins = new ArrayList<>(List.of("http://localhost:5173"));

        public List<String> getAllowedOrigins() {
            return allowedOrigins;
        }

        public void setAllowedOrigins(List<String> allowedOrigins) {
            this.allowedOrigins = allowedOrigins;
        }
    }

    public static class Session {
        private boolean cookieSecure;

        public boolean isCookieSecure() {
            return cookieSecure;
        }

        public void setCookieSecure(boolean cookieSecure) {
            this.cookieSecure = cookieSecure;
        }
    }

    public static class Security {
        private int loginRateLimitPerMinute = 10;

        public int getLoginRateLimitPerMinute() {
            return loginRateLimitPerMinute;
        }

        public void setLoginRateLimitPerMinute(int loginRateLimitPerMinute) {
            this.loginRateLimitPerMinute = loginRateLimitPerMinute;
        }
    }

    public static class Demo {
        private boolean allowRemoteSeed;

        public boolean isAllowRemoteSeed() {
            return allowRemoteSeed;
        }

        public void setAllowRemoteSeed(boolean allowRemoteSeed) {
            this.allowRemoteSeed = allowRemoteSeed;
        }
    }

    public static class Github {
        private String token = "";
        private String webhookSecret = "";
        private String mode = "demo";
        private String apiBaseUrl = "https://api.github.com";

        /**
         * Live calls require both an explicit live mode and a token. A token alone
         * is not enough, which prevents accidental live calls in local development.
         */
        public boolean isLive() {
            return "live".equalsIgnoreCase(mode) && token != null && !token.isBlank();
        }

        public boolean isWebhookConfigured() {
            return webhookSecret != null && !webhookSecret.isBlank();
        }

        public String getToken() {
            return token;
        }

        public void setToken(String token) {
            this.token = token;
        }

        public String getWebhookSecret() {
            return webhookSecret;
        }

        public void setWebhookSecret(String webhookSecret) {
            this.webhookSecret = webhookSecret;
        }

        public String getMode() {
            return mode;
        }

        public void setMode(String mode) {
            this.mode = mode;
        }

        public String getApiBaseUrl() {
            return apiBaseUrl;
        }

        public void setApiBaseUrl(String apiBaseUrl) {
            this.apiBaseUrl = apiBaseUrl;
        }
    }
}
