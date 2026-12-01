package com.devflow.dto;

import com.devflow.dto.common.UserRef;
import com.devflow.entity.enums.WorkspaceRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class WorkspaceDtos {

    private WorkspaceDtos() {
    }

    public record CreateWorkspaceRequest(
            @NotBlank(message = "Workspace name is required.")
            @Size(min = 2, max = 120, message = "Workspace name must be 2-120 characters.")
            String name,

            @Size(max = 2000, message = "Description is too long.")
            String description
    ) {
    }

    public record UpdateWorkspaceRequest(
            @NotBlank(message = "Workspace name is required.")
            @Size(min = 2, max = 120, message = "Workspace name must be 2-120 characters.")
            String name,

            @Size(max = 2000, message = "Description is too long.")
            String description
    ) {
    }

    public record WorkspaceResponse(
            Long id,
            String name,
            String slug,
            String description,
            UserRef owner,
            WorkspaceRole currentUserRole,
            long memberCount,
            long projectCount,
            Instant createdAt
    ) {
    }

    public record MemberResponse(
            Long id,
            UserRef user,
            WorkspaceRole role,
            Instant joinedAt
    ) {
    }

    public record InviteRequest(
            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            @Size(max = 255, message = "Email is too long.")
            String email,

            @NotNull(message = "Role is required.")
            WorkspaceRole role
    ) {
    }

    public record InvitationResponse(
            Long id,
            String email,
            WorkspaceRole role,
            Instant expiresAt,
            String inviteUrl,
            Instant createdAt
    ) {
    }

    public record UpdateMemberRoleRequest(
            @NotNull(message = "Role is required.")
            WorkspaceRole role
    ) {
    }

    public record InvitationPreview(
            String workspaceName,
            String workspaceSlug,
            String email,
            WorkspaceRole role,
            Instant expiresAt,
            boolean expired,
            boolean accepted
    ) {
    }

    public record AcceptInvitationResponse(
            Long workspaceId,
            String workspaceName,
            String message
    ) {
    }

    public record AuditLogResponse(
            Long id,
            String eventType,
            String details,
            UserRef actor,
            String ipAddress,
            Instant createdAt
    ) {
    }
}
