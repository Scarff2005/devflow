package com.devflow.dto;

import com.devflow.dto.common.UserRef;
import com.devflow.entity.enums.SprintStatus;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

public final class TaskDtos {

    private TaskDtos() {
    }

    public record CreateTaskRequest(
            @NotBlank(message = "Task title is required.")
            @Size(max = 240, message = "Title must be at most 240 characters.")
            String title,

            @Size(max = 20000, message = "Description is too long.")
            String description,

            @NotNull(message = "Priority is required.")
            TaskPriority priority,

            Long assigneeId,
            Long sprintId,
            LocalDate dueDate,
            @Size(max = 50, message = "Select at most 50 labels.")
            Set<Long> labelIds
    ) {
    }

    public record UpdateTaskRequest(
            @NotBlank(message = "Task title is required.")
            @Size(max = 240, message = "Title must be at most 240 characters.")
            String title,

            @Size(max = 20000, message = "Description is too long.")
            String description,

            @NotNull(message = "Priority is required.")
            TaskPriority priority,

            Long assigneeId,
            Long sprintId,
            LocalDate dueDate,
            @Size(max = 50, message = "Select at most 50 labels.")
            Set<Long> labelIds,

            @NotNull(message = "Task version is required.")
            @jakarta.validation.constraints.Min(value = 0, message = "Task version cannot be negative.")
            Long version
    ) {
    }

    public record ChangeStatusRequest(
            @NotNull(message = "Status is required.")
            TaskStatus status,

            @NotNull(message = "Task version is required.")
            Long version
    ) {
    }

    public record SprintRef(Long id, String name, SprintStatus status) {
    }

    public record LabelResponse(Long id, String name, String color) {
    }

    public record TaskSummary(
            Long id,
            String key,
            Long projectId,
            String projectKey,
            String title,
            TaskStatus status,
            TaskPriority priority,
            UserRef assignee,
            SprintRef sprint,
            LocalDate dueDate,
            boolean archived,
            Long version,
            List<LabelResponse> labels,
            Instant updatedAt
    ) {
    }

    public record TaskResponse(
            Long id,
            String key,
            Long projectId,
            String projectKey,
            String title,
            String description,
            TaskStatus status,
            TaskPriority priority,
            UserRef assignee,
            UserRef reporter,
            SprintRef sprint,
            LocalDate dueDate,
            Instant completedAt,
            boolean archived,
            Long version,
            List<LabelResponse> labels,
            long commentCount,
            long pullRequestCount,
            long branchCount,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record TaskDetailResponse(
            TaskResponse task,
            List<CommentResponse> comments,
            List<BranchResponse> branches,
            List<GithubDtos.PullRequestResponse> pullRequests,
            List<ActivityDtos.ActivityResponse> activity
    ) {
    }

    public record CommentRequest(
            @NotBlank(message = "Comment cannot be empty.")
            @Size(max = 5000, message = "Comment must be at most 5000 characters.")
            String body
    ) {
    }

    public record CommentResponse(
            Long id,
            UserRef author,
            String body,
            boolean edited,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record LabelRequest(
            @NotBlank(message = "Label name is required.")
            @Size(max = 60, message = "Label name must be at most 60 characters.")
            String name,

            @NotBlank(message = "Label colour is required.")
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "Colour must be a hex value such as #E8834A.")
            String color
    ) {
    }

    public record BranchResponse(
            Long id,
            Long repositoryId,
            String repositoryFullName,
            String branchName,
            Instant createdAt
    ) {
    }
}
