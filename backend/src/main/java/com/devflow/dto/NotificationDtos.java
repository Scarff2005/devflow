package com.devflow.dto;

import com.devflow.entity.enums.NotificationType;

import java.time.Instant;

public final class NotificationDtos {

    private NotificationDtos() {
    }

    public record NotificationResponse(
            Long id,
            NotificationType type,
            String title,
            String body,
            String link,
            boolean read,
            Instant readAt,
            Instant createdAt
    ) {
    }

    public record UnreadCountResponse(long count) {
    }
}
