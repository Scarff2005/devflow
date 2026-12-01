package com.devflow.service;

import com.devflow.config.DevFlowProperties;
import com.devflow.dto.WorkspaceDtos;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceInvitation;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.ForbiddenException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceInvitationRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.devflow.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class InvitationService {

    private static final Duration INVITATION_TTL = Duration.ofDays(7);

    private final WorkspaceInvitationRepository invitationRepository;
    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final AccessService accessService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final MapperService mapper;
    private final CurrentUser currentUser;
    private final DevFlowProperties properties;

    public InvitationService(WorkspaceInvitationRepository invitationRepository,
                             WorkspaceRepository workspaceRepository,
                             WorkspaceMemberRepository memberRepository,
                             UserRepository userRepository,
                             AccessService accessService,
                             NotificationService notificationService,
                             AuditService auditService,
                             MapperService mapper,
                             CurrentUser currentUser,
                             DevFlowProperties properties) {
        this.invitationRepository = invitationRepository;
        this.workspaceRepository = workspaceRepository;
        this.memberRepository = memberRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.mapper = mapper;
        this.currentUser = currentUser;
        this.properties = properties;
    }

    @Transactional
    public WorkspaceDtos.InvitationResponse create(Long workspaceId, WorkspaceDtos.InviteRequest request) {
        accessService.requireOwner(workspaceId);
        if (request.role() == WorkspaceRole.WORKSPACE_OWNER) {
            throw new BusinessRuleException("A workspace can have only one owner.");
        }
        Workspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new NotFoundException("Workspace not found."));
        String email = request.email().trim().toLowerCase(Locale.ROOT);

        userRepository.findByEmailIgnoreCase(email).ifPresent(existing -> {
            if (memberRepository.existsByWorkspaceIdAndUserId(workspaceId, existing.getId())) {
                throw new ConflictException("This person is already a workspace member.");
            }
        });
        if (invitationRepository.existsByWorkspaceIdAndEmailIgnoreCaseAndAcceptedAtIsNull(workspaceId, email)) {
            throw new ConflictException("A pending invitation already exists for this email.");
        }

        User inviter = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new NotFoundException("User not found."));
        WorkspaceInvitation invitation = new WorkspaceInvitation();
        invitation.setWorkspace(workspace);
        invitation.setEmail(email);
        invitation.setRole(request.role());
        invitation.setToken(UUID.randomUUID().toString().replace("-", "")
                + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        invitation.setInvitedBy(inviter);
        invitation.setExpiresAt(Instant.now().plus(INVITATION_TTL));
        invitationRepository.save(invitation);

        userRepository.findByEmailIgnoreCase(email).ifPresent(invitee ->
                notificationService.notifyUser(invitee, workspace, NotificationType.INVITATION,
                        "You have been invited to " + workspace.getName(),
                        inviter.getDisplayName() + " invited you as " + roleLabel(request.role()) + ".",
                        "/invitations/" + invitation.getToken()));

        auditService.record(workspace, inviter, "INVITATION_CREATED",
                "Invited " + email + " as " + request.role());
        return toResponse(invitation);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceDtos.InvitationResponse> list(Long workspaceId) {
        accessService.requireOwner(workspaceId);
        return invitationRepository.findAllByWorkspaceIdAndAcceptedAtIsNullOrderByCreatedAtDesc(workspaceId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public void revoke(Long workspaceId, Long invitationId) {
        accessService.requireOwner(workspaceId);
        WorkspaceInvitation invitation = invitationRepository.findById(invitationId)
                .filter(item -> item.getWorkspace().getId().equals(workspaceId))
                .orElseThrow(() -> new NotFoundException("Invitation not found."));
        invitationRepository.delete(invitation);
        auditService.record(invitation.getWorkspace(), null, "INVITATION_REVOKED",
                "Revoked invitation for " + invitation.getEmail());
    }

    @Transactional(readOnly = true)
    public WorkspaceDtos.InvitationPreview preview(String token) {
        WorkspaceInvitation invitation = invitationRepository.findWithWorkspaceByToken(token)
                .orElseThrow(() -> new NotFoundException("Invitation not found."));
        return new WorkspaceDtos.InvitationPreview(
                invitation.getWorkspace().getName(),
                invitation.getWorkspace().getSlug(),
                maskEmail(invitation.getEmail()),
                invitation.getRole(),
                invitation.getExpiresAt(),
                invitation.getExpiresAt().isBefore(Instant.now()),
                invitation.getAcceptedAt() != null
        );
    }

    @Transactional
    public WorkspaceDtos.AcceptInvitationResponse acceptForCurrentUser(String token) {
        User user = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new NotFoundException("User not found."));
        Workspace workspace = acceptForUser(token, user);
        return new WorkspaceDtos.AcceptInvitationResponse(workspace.getId(), workspace.getName(),
                "You joined " + workspace.getName() + ".");
    }

    /**
     * Also used during registration, before an authenticated session exists.
     */
    @Transactional
    public Workspace acceptForUser(String token, User user) {
        WorkspaceInvitation invitation = invitationRepository.findWithWorkspaceByToken(token)
                .orElseThrow(() -> new NotFoundException("Invitation not found."));
        if (invitation.getAcceptedAt() != null) {
            throw new ConflictException("This invitation has already been used.");
        }
        if (invitation.getExpiresAt().isBefore(Instant.now())) {
            throw new BusinessRuleException("This invitation has expired. Ask a workspace owner for a new one.");
        }
        if (!invitation.getEmail().equalsIgnoreCase(user.getEmail())) {
            throw new ForbiddenException("This invitation was issued to a different email address.");
        }

        Workspace workspace = invitation.getWorkspace();
        if (!memberRepository.existsByWorkspaceIdAndUserId(workspace.getId(), user.getId())) {
            WorkspaceMember membership = new WorkspaceMember();
            membership.setWorkspace(workspace);
            membership.setUser(user);
            membership.setRole(invitation.getRole());
            memberRepository.save(membership);
        }
        invitation.setAcceptedAt(Instant.now());
        auditService.record(workspace, user, "INVITATION_ACCEPTED",
                user.getEmail() + " joined as " + invitation.getRole());
        notificationService.notifyUser(invitation.getInvitedBy(), workspace, NotificationType.INVITATION,
                user.getDisplayName() + " joined " + workspace.getName(),
                user.getEmail() + " accepted your invitation.",
                "/w/" + workspace.getId() + "/team");
        return workspace;
    }

    private WorkspaceDtos.InvitationResponse toResponse(WorkspaceInvitation invitation) {
        return new WorkspaceDtos.InvitationResponse(
                invitation.getId(),
                invitation.getEmail(),
                invitation.getRole(),
                invitation.getExpiresAt(),
                properties.getFrontendBaseUrl() + "/invitations/" + invitation.getToken(),
                invitation.getCreatedAt()
        );
    }

    private String roleLabel(WorkspaceRole role) {
        return switch (role) {
            case WORKSPACE_OWNER -> "owner";
            case PROJECT_MANAGER -> "project manager";
            case DEVELOPER -> "developer";
        };
    }

    private String maskEmail(String email) {
        int at = email.indexOf('@');
        if (at <= 1) {
            return "***" + (at >= 0 ? email.substring(at) : "");
        }
        return email.charAt(0) + "***" + email.substring(at);
    }
}
