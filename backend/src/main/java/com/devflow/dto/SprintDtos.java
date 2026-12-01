package com.devflow.dto;

import com.devflow.entity.enums.SprintStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class SprintDtos {

    private SprintDtos() {
    }

    public record SprintRequest(
            @NotBlank(message = "Sprint name is required.")
            @Size(max = 120, message = "Sprint name must be at most 120 characters.")
            String name,

            @Size(max = 1000, message = "Sprint goal is too long.")
            String goal,

            @NotNull(message = "Start date is required.")
            LocalDate startDate,

            @NotNull(message = "End date is required.")
            LocalDate endDate
    ) {
    }

    public record SprintResponse(
            Long id,
            Long projectId,
            String name,
            String goal,
            SprintStatus status,
            LocalDate startDate,
            LocalDate endDate,
            Instant startedAt,
            Instant completedAt,
            long totalTasks,
            long doneTasks,
            long blockedTasks,
            int progress,
            Instant createdAt
    ) {
    }

    public record SprintDetailResponse(
            SprintResponse sprint,
            List<TaskDtos.TaskSummary> tasks
    ) {
    }

    public record CompleteSprintRequest(
            @Positive(message = "Target sprint id must be positive.")
            Long moveIncompleteToSprintId
    ) {
    }

    public record AddSprintTaskRequest(
            @NotNull(message = "Task is required.")
            Long taskId
    ) {
    }
}
