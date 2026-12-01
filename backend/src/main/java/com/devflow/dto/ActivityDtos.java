package com.devflow.dto;

import com.devflow.dto.common.UserRef;

import java.time.Instant;

public final class ActivityDtos {

    private ActivityDtos() {
    }

    public record ActivityResponse(
            Long id,
            String action,
            String entityType,
            Long entityId,
            String summary,
            UserRef actor,
            Long projectId,
            String projectName,
            Long taskId,
            String taskKey,
            Instant createdAt
    ) {
    }
}
