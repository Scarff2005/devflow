package com.devflow.controller;

import com.devflow.dto.AnalyticsDtos;
import com.devflow.security.AppUserPrincipal;
import com.devflow.service.AnalyticsService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/dashboard")
    public AnalyticsDtos.DashboardResponse dashboard(@PathVariable Long workspaceId,
                                                     @AuthenticationPrincipal AppUserPrincipal principal) {
        return analyticsService.dashboard(workspaceId, principal.getId());
    }

    @GetMapping("/projects/{projectId}/analytics")
    public AnalyticsDtos.ProjectAnalyticsResponse projectAnalytics(@PathVariable Long workspaceId,
                                                                   @PathVariable Long projectId) {
        return analyticsService.projectAnalytics(workspaceId, projectId);
    }
}
