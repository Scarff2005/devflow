package com.devflow.security;

import com.devflow.config.DevFlowProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Small fixed-window limiter for credential endpoints. It is intentionally
 * in-memory: DevFlow is a single-node application. In a clustered deployment
 * this would move to a shared store such as Redis.
 */
public class LoginRateLimitFilter extends OncePerRequestFilter {

    private static final int MAX_TRACKED_KEYS = 20_000;

    private final DevFlowProperties properties;
    private final SecurityErrorWriter errorWriter;
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public LoginRateLimitFilter(DevFlowProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.errorWriter = new SecurityErrorWriter(objectMapper);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        return !("/api/auth/login".equals(path) || "/api/auth/register".equals(path));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        int limit = Math.max(1, properties.getSecurity().getLoginRateLimitPerMinute());
        long epochMinute = Instant.now().getEpochSecond() / 60;
        String key = request.getRemoteAddr() + "|" + request.getRequestURI();

        if (windows.size() > MAX_TRACKED_KEYS) {
            windows.clear();
        }

        Window window = windows.compute(key, (k, existing) -> {
            if (existing == null || existing.minute != epochMinute) {
                return new Window(epochMinute, new AtomicInteger(1));
            }
            existing.count.incrementAndGet();
            return existing;
        });

        if (window.count.get() > limit) {
            response.setHeader("Retry-After", "60");
            errorWriter.write(response, 429, "RATE_LIMITED",
                    "Too many attempts. Wait a minute and try again.",
                    request.getRequestURI(), org.slf4j.MDC.get("requestId"));
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static final class Window {
        private final long minute;
        private final AtomicInteger count;

        private Window(long minute, AtomicInteger count) {
            this.minute = minute;
            this.count = count;
        }
    }
}
