package com.devflow.controller;

import com.devflow.dto.ActivityDtos;
import com.devflow.dto.ProjectDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.dto.common.PageResponse;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @GetMapping
    public PageResponse<ProjectDtos.ProjectSummary> list(
            @PathVariable Long workspaceId,
            @RequestParam(required = false) ProjectStatus status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "updatedAt,desc") String sort) {
        return projectService.list(workspaceId, status, q, page, size, sort);
    }

    @PostMapping
    public ResponseEntity<ProjectDtos.ProjectDetail> create(
            @PathVariable Long workspaceId,
            @Valid @RequestBody ProjectDtos.CreateProjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.create(workspaceId, request));
    }

    @GetMapping("/{projectId}")
    public ProjectDtos.ProjectDetail get(@PathVariable Long workspaceId, @PathVariable Long projectId) {
        return projectService.get(workspaceId, projectId);
    }

    @PutMapping("/{projectId}")
    public ProjectDtos.ProjectDetail update(@PathVariable Long workspaceId,
                                            @PathVariable Long projectId,
                                            @Valid @RequestBody ProjectDtos.UpdateProjectRequest request) {
        return projectService.update(workspaceId, projectId, request);
    }

    @GetMapping("/{projectId}/members")
    public List<ProjectDtos.ProjectMemberResponse> members(@PathVariable Long workspaceId,
                                                           @PathVariable Long projectId) {
        return projectService.members(workspaceId, projectId);
    }

    @PostMapping("/{projectId}/members")
    public ResponseEntity<ProjectDtos.ProjectMemberResponse> addMember(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @Valid @RequestBody ProjectDtos.AddProjectMemberRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(projectService.addMember(workspaceId, projectId, request.userId()));
    }

    @DeleteMapping("/{projectId}/members/{userId}")
    public ResponseEntity<Void> removeMember(@PathVariable Long workspaceId,
                                             @PathVariable Long projectId,
                                             @PathVariable Long userId) {
        projectService.removeMember(workspaceId, projectId, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{projectId}/labels")
    public List<TaskDtos.LabelResponse> labels(@PathVariable Long workspaceId, @PathVariable Long projectId) {
        return projectService.labels(workspaceId, projectId);
    }

    @PostMapping("/{projectId}/labels")
    public ResponseEntity<TaskDtos.LabelResponse> createLabel(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @Valid @RequestBody TaskDtos.LabelRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(projectService.createLabel(workspaceId, projectId, request));
    }

    @PutMapping("/{projectId}/labels/{labelId}")
    public TaskDtos.LabelResponse updateLabel(@PathVariable Long workspaceId,
                                              @PathVariable Long projectId,
                                              @PathVariable Long labelId,
                                              @Valid @RequestBody TaskDtos.LabelRequest request) {
        return projectService.updateLabel(workspaceId, projectId, labelId, request);
    }

    @DeleteMapping("/{projectId}/labels/{labelId}")
    public ResponseEntity<Void> deleteLabel(@PathVariable Long workspaceId,
                                            @PathVariable Long projectId,
                                            @PathVariable Long labelId) {
        projectService.deleteLabel(workspaceId, projectId, labelId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{projectId}/activity")
    public PageResponse<ActivityDtos.ActivityResponse> activity(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        return projectService.activity(workspaceId, projectId, page, size, sort);
    }
}
