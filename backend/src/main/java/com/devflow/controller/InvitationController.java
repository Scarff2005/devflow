package com.devflow.controller;

import com.devflow.dto.WorkspaceDtos;
import com.devflow.service.InvitationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/invitations")
public class InvitationController {

    private final InvitationService invitationService;

    public InvitationController(InvitationService invitationService) {
        this.invitationService = invitationService;
    }

    @GetMapping("/{token}")
    public WorkspaceDtos.InvitationPreview preview(@PathVariable String token) {
        return invitationService.preview(token);
    }

    @PostMapping("/{token}/accept")
    public WorkspaceDtos.AcceptInvitationResponse accept(@PathVariable String token) {
        return invitationService.acceptForCurrentUser(token);
    }
}
