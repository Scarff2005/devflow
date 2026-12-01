package com.devflow.service;

import com.devflow.dto.AuthDtos;
import com.devflow.dto.WorkspaceDtos;
import com.devflow.dto.common.PageResponse;
import com.devflow.entity.Project;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.ProjectMemberRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.devflow.security.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
public class WorkspaceService {

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final UserRepository userRepository;
    private final AccessService accessService;
    private final CurrentUser currentUser;
    private final AuditService auditService;
    private final NotificationService notificationService;
    private final MapperService mapper;

    public WorkspaceService(WorkspaceRepository workspaceRepository,
                            WorkspaceMemberRepository memberRepository,
                            ProjectRepository projectRepository,
                            ProjectMemberRepository projectMemberRepository,
                            UserRepository userRepository,
                            AccessService accessService,
                            CurrentUser currentUser,
                            AuditService auditService,
                            NotificationService notificationService,
                            MapperService mapper) {
        this.workspaceRepository = workspaceRepository;
        this.memberRepository = memberRepository;
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.currentUser = currentUser;
        this.auditService = auditService;
        this.notificationService = notificationService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<WorkspaceDtos.WorkspaceResponse> listMine() {
        Long userId = currentUser.id();
        return memberRepository.findAllByUserIdOrderByWorkspaceNameAsc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public WorkspaceDtos.WorkspaceResponse create(WorkspaceDtos.CreateWorkspaceRequest request) {
        User owner = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new NotFoundException("User not found."));
        Workspace workspace = new Workspace();
        workspace.setName(request.name().trim());
        workspace.setSlug(uniqueSlug(request.name()));
        workspace.setDescription(blankToNull(request.description()));
        workspace.setOwner(owner);
        workspaceRepository.save(workspace);

        WorkspaceMember membership = new WorkspaceMember();
        membership.setWorkspace(workspace);
        membership.setUser(owner);
        membership.setRole(WorkspaceRole.WORKSPACE_OWNER);
        memberRepository.save(membership);

        auditService.record(workspace, owner, "WORKSPACE_CREATED", "Created workspace " + workspace.getName());
        return toResponse(membership);
    }

    @Transactional(readOnly = true)
    public WorkspaceDtos.WorkspaceResponse get(Long workspaceId) {
        WorkspaceMember member = accessService.requireMember(workspaceId);
        return toResponse(member);
    }

    @Transactional
    public WorkspaceDtos.WorkspaceResponse update(Long workspaceId, WorkspaceDtos.UpdateWorkspaceRequest request) {
        accessService.requireOwner(workspaceId);
        Workspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new NotFoundException("Workspace not found."));
        WorkspaceMember member = memberRepository.findByWorkspaceIdAndUserId(workspaceId, currentUser.id())
                .orElseThrow(() -> new NotFoundException("Workspace not found."));
        workspace.setName(request.name().trim());
        workspace.setDescription(blankToNull(request.description()));
        auditService.record(workspace, member.getUser(), "WORKSPACE_UPDATED", "Updated workspace settings.");
        return toResponse(member);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceDtos.MemberResponse> members(Long workspaceId) {
        accessService.requireMember(workspaceId);
        return memberRepository.findAllByWorkspaceIdOrderByCreatedAtAsc(workspaceId).stream()
                .map(mapper::workspaceMember)
                .toList();
    }

    @Transactional
    public WorkspaceDtos.MemberResponse changeRole(Long workspaceId, Long targetUserId,
                                                   WorkspaceDtos.UpdateMemberRoleRequest request) {
        accessService.requireOwner(workspaceId);
        if (request.role() == WorkspaceRole.WORKSPACE_OWNER) {
            throw new BusinessRuleException("Ownership transfer is not supported; a workspace has one owner.");
        }
        if (targetUserId.equals(currentUser.id())) {
            throw new BusinessRuleException("You cannot change your own owner role.");
        }
        WorkspaceMember target = memberRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new NotFoundException("Member not found."));
        WorkspaceRole previous = target.getRole();
        target.setRole(request.role());
        Workspace workspace = target.getWorkspace();
        User actor = userRepository.findById(currentUser.id()).orElse(null);
        auditService.record(workspace, actor, "MEMBER_ROLE_CHANGED",
                target.getUser().getEmail() + ": " + previous + " -> " + request.role());
        notificationService.notifyUser(target.getUser(), workspace, NotificationType.SYSTEM,
                "Your workspace role changed",
                "You are now " + roleLabel(request.role()) + " in " + workspace.getName() + ".",
                "/w/" + workspaceId + "/team");
        return mapper.workspaceMember(target);
    }

    @Transactional
    public void removeMember(Long workspaceId, Long targetUserId) {
        accessService.requireOwner(workspaceId);
        if (targetUserId.equals(currentUser.id())) {
            throw new BusinessRuleException("You cannot remove yourself from a workspace you own.");
        }
        WorkspaceMember target = memberRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new NotFoundException("Member not found."));
        if (target.getRole() == WorkspaceRole.WORKSPACE_OWNER) {
            throw new BusinessRuleException("The workspace owner cannot be removed.");
        }
        if (projectRepository.existsByWorkspaceIdAndOwnerId(workspaceId, targetUserId)) {
            throw new ConflictException("Reassign projects owned by this member before removing them.");
        }
        Workspace workspace = target.getWorkspace();
        notificationService.notifyUser(target.getUser(), workspace, NotificationType.SYSTEM,
                "You were removed from " + workspace.getName(),
                "You no longer have access to this workspace.", null);
        projectMemberRepository.deleteByUserAndWorkspace(targetUserId, workspaceId);
        memberRepository.delete(target);
        auditService.record(workspace, null, "MEMBER_REMOVED", target.getUser().getEmail() + " was removed.");
    }

    @Transactional(readOnly = true)
    public PageResponse<WorkspaceDtos.AuditLogResponse> auditLogs(Long workspaceId, Pageable pageable) {
        accessService.requireOwner(workspaceId);
        Page<WorkspaceDtos.AuditLogResponse> page = auditService.listForWorkspace(workspaceId, pageable);
        return PageResponse.of(page);
    }

    private WorkspaceDtos.WorkspaceResponse toResponse(WorkspaceMember membership) {
        Workspace workspace = membership.getWorkspace();
        return new WorkspaceDtos.WorkspaceResponse(
                workspace.getId(),
                workspace.getName(),
                workspace.getSlug(),
                workspace.getDescription(),
                mapper.user(workspace.getOwner()),
                membership.getRole(),
                memberRepository.countByWorkspaceId(workspace.getId()),
                projectRepository.countByWorkspaceIdAndStatusNot(workspace.getId(), ProjectStatus.ARCHIVED),
                workspace.getCreatedAt()
        );
    }

    private String uniqueSlug(String name) {
        String base = name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
        if (base.isBlank()) {
            base = "workspace";
        }
        if (base.length() > 60) {
            base = base.substring(0, 60).replaceAll("-+$", "");
        }
        String slug = base;
        int suffix = 2;
        while (workspaceRepository.existsBySlug(slug)) {
            String candidate = base + "-" + suffix++;
            slug = candidate.length() > 80 ? candidate.substring(0, 80) : candidate;
        }
        return slug;
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String roleLabel(WorkspaceRole role) {
        return switch (role) {
            case WORKSPACE_OWNER -> "the workspace owner";
            case PROJECT_MANAGER -> "a project manager";
            case DEVELOPER -> "a developer";
        };
    }
}
