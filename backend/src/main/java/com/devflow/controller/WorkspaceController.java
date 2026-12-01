package com.devflow.controller;

import com.devflow.dto.WorkspaceDtos;
import com.devflow.dto.common.PageResponse;
import com.devflow.service.InvitationService;
import com.devflow.service.WorkspaceService;
import com.devflow.util.PageRequestFactory;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/workspaces")
public class WorkspaceController {

    private final WorkspaceService workspaceService;
    private final InvitationService invitationService;

    public WorkspaceController(WorkspaceService workspaceService, InvitationService invitationService) {
        this.workspaceService = workspaceService;
        this.invitationService = invitationService;
    }

    @GetMapping
    public List<WorkspaceDtos.WorkspaceResponse> list() {
        return workspaceService.listMine();
    }

    @PostMapping
    public ResponseEntity<WorkspaceDtos.WorkspaceResponse> create(
            @Valid @RequestBody WorkspaceDtos.CreateWorkspaceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workspaceService.create(request));
    }

    @GetMapping("/{workspaceId}")
    public WorkspaceDtos.WorkspaceResponse get(@PathVariable Long workspaceId) {
        return workspaceService.get(workspaceId);
    }

    @PatchMapping("/{workspaceId}")
    public WorkspaceDtos.WorkspaceResponse update(@PathVariable Long workspaceId,
                                                  @Valid @RequestBody WorkspaceDtos.UpdateWorkspaceRequest request) {
        return workspaceService.update(workspaceId, request);
    }

    @GetMapping("/{workspaceId}/members")
    public List<WorkspaceDtos.MemberResponse> members(@PathVariable Long workspaceId) {
        return workspaceService.members(workspaceId);
    }

    @PatchMapping("/{workspaceId}/members/{userId}")
    public WorkspaceDtos.MemberResponse changeRole(@PathVariable Long workspaceId,
                                                   @PathVariable Long userId,
                                                   @Valid @RequestBody WorkspaceDtos.UpdateMemberRoleRequest request) {
        return workspaceService.changeRole(workspaceId, userId, request);
    }

    @DeleteMapping("/{workspaceId}/members/{userId}")
    public ResponseEntity<Void> removeMember(@PathVariable Long workspaceId, @PathVariable Long userId) {
        workspaceService.removeMember(workspaceId, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{workspaceId}/invitations")
    public List<WorkspaceDtos.InvitationResponse> invitations(@PathVariable Long workspaceId) {
        return invitationService.list(workspaceId);
    }

    @PostMapping("/{workspaceId}/invitations")
    public ResponseEntity<WorkspaceDtos.InvitationResponse> invite(
            @PathVariable Long workspaceId,
            @Valid @RequestBody WorkspaceDtos.InviteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(invitationService.create(workspaceId, request));
    }

    @DeleteMapping("/{workspaceId}/invitations/{invitationId}")
    public ResponseEntity<Void> revokeInvitation(@PathVariable Long workspaceId,
                                                 @PathVariable Long invitationId) {
        invitationService.revoke(workspaceId, invitationId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{workspaceId}/audit-logs")
    public PageResponse<WorkspaceDtos.AuditLogResponse> auditLogs(
            @PathVariable Long workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        return workspaceService.auditLogs(workspaceId,
                PageRequestFactory.create(page, size, sort, Set.of("createdAt"), "createdAt"));
    }
}
