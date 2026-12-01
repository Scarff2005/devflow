package com.devflow.dto;

import com.devflow.entity.User;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.validation.StrongPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            @Size(max = 255, message = "Email is too long.")
            String email,

            @NotBlank(message = "Display name is required.")
            @Size(min = 2, max = 120, message = "Display name must be 2-120 characters.")
            String displayName,

            @NotBlank(message = "Password is required.")
            @StrongPassword
            String password,

            @NotBlank(message = "Please confirm your password.")
            @Size(max = 72, message = "Password must be at most 72 characters.")
            String confirmPassword,

            @Size(max = 80, message = "Invitation token is invalid.")
            String invitationToken
    ) {
    }

    public record LoginRequest(
            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            @Size(max = 255, message = "Email is too long.")
            String email,

            @NotBlank(message = "Password is required.")
            @Size(max = 200, message = "Password is too long.")
            String password
    ) {
    }

    public record UserProfile(
            Long id,
            String email,
            String displayName,
            String jobTitle,
            Instant createdAt
    ) {
        public static UserProfile from(User user) {
            return new UserProfile(user.getId(), user.getEmail(), user.getDisplayName(),
                    user.getJobTitle(), user.getCreatedAt());
        }
    }

    public record WorkspaceMembership(
            Long id,
            String name,
            String slug,
            WorkspaceRole role
    ) {
    }

    public record CurrentUserResponse(
            UserProfile user,
            List<WorkspaceMembership> workspaces
    ) {
    }

    public record UpdateProfileRequest(
            @NotBlank(message = "Display name is required.")
            @Size(min = 2, max = 120, message = "Display name must be 2-120 characters.")
            String displayName,

            @Size(max = 120, message = "Job title is too long.")
            String jobTitle
    ) {
    }

    public record ChangePasswordRequest(
            @NotBlank(message = "Current password is required.")
            @Size(max = 200, message = "Current password is too long.")
            String currentPassword,

            @NotBlank(message = "New password is required.")
            @StrongPassword
            String newPassword,

            @NotBlank(message = "Please confirm the new password.")
            @Size(max = 72, message = "New password must be at most 72 characters.")
            String confirmPassword
    ) {
    }

    public record CsrfResponse(String headerName, String parameterName, String token) {
    }
}
