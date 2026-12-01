package com.devflow.dto;

import com.devflow.dto.common.UserRef;
import com.devflow.entity.enums.ProjectStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class ProjectDtos {

    private ProjectDtos() {
    }

    public record CreateProjectRequest(
            @NotBlank(message = "Project name is required.")
            @Size(min = 2, max = 160, message = "Project name must be 2-160 characters.")
            String name,

            @NotBlank(message = "Project key is required.")
            @Pattern(regexp = "^[A-Z][A-Z0-9]{1,9}$",
                    message = "Key must start with a letter and contain 2-10 upper-case letters or digits.")
            String key,

            @Size(max = 4000, message = "Description is too long.")
            String description,

            @NotNull(message = "Project owner is required.")
            Long ownerId,

            LocalDate startDate,
            LocalDate dueDate
    ) {
    }

    public record UpdateProjectRequest(
            @NotBlank(message = "Project name is required.")
            @Size(min = 2, max = 160, message = "Project name must be 2-160 characters.")
            String name,

            @Size(max = 4000, message = "Description is too long.")
            String description,

            @NotNull(message = "Status is required.")
            ProjectStatus status,

            @NotNull(message = "Project owner is required.")
            Long ownerId,

            LocalDate startDate,
            LocalDate dueDate
    ) {
    }

    public record ProjectSummary(
            Long id,
            String key,
            String name,
            String description,
            ProjectStatus status,
            UserRef owner,
            LocalDate startDate,
            LocalDate dueDate,
            long memberCount,
            long taskCount,
            long doneCount,
            Instant updatedAt
    ) {
    }

    public record ProjectMemberResponse(
            Long id,
            UserRef user,
            Instant addedAt
    ) {
    }

    public record ProjectDetail(
            ProjectSummary project,
            List<ProjectMemberResponse> members,
            List<TaskDtos.LabelResponse> labels
    ) {
    }

    public record AddProjectMemberRequest(
            @NotNull(message = "User is required.")
            Long userId
    ) {
    }
}
