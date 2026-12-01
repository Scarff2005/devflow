package com.devflow.controller;

import com.devflow.dto.SprintDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.service.SprintService;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}/sprints")
public class SprintController {

    private final SprintService sprintService;

    public SprintController(SprintService sprintService) {
        this.sprintService = sprintService;
    }

    @GetMapping
    public List<SprintDtos.SprintResponse> list(@PathVariable Long workspaceId,
                                                @PathVariable Long projectId) {
        return sprintService.list(workspaceId, projectId);
    }

    @GetMapping("/active")
    public SprintDtos.SprintDetailResponse active(@PathVariable Long workspaceId,
                                                  @PathVariable Long projectId) {
        return sprintService.active(workspaceId, projectId);
    }

    @PostMapping
    public ResponseEntity<SprintDtos.SprintResponse> create(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @Valid @RequestBody SprintDtos.SprintRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(sprintService.create(workspaceId, projectId, request));
    }

    @GetMapping("/{sprintId}")
    public SprintDtos.SprintDetailResponse get(@PathVariable Long workspaceId,
                                               @PathVariable Long projectId,
                                               @PathVariable Long sprintId) {
        return sprintService.get(workspaceId, projectId, sprintId);
    }

    @PutMapping("/{sprintId}")
    public SprintDtos.SprintResponse update(@PathVariable Long workspaceId,
                                            @PathVariable Long projectId,
                                            @PathVariable Long sprintId,
                                            @Valid @RequestBody SprintDtos.SprintRequest request) {
        return sprintService.update(workspaceId, projectId, sprintId, request);
    }

    @PostMapping("/{sprintId}/start")
    public SprintDtos.SprintResponse start(@PathVariable Long workspaceId,
                                           @PathVariable Long projectId,
                                           @PathVariable Long sprintId) {
        return sprintService.start(workspaceId, projectId, sprintId);
    }

    @PostMapping("/{sprintId}/complete")
    public SprintDtos.SprintResponse complete(@PathVariable Long workspaceId,
                                              @PathVariable Long projectId,
                                              @PathVariable Long sprintId,
                                              @Valid @RequestBody(required = false) SprintDtos.CompleteSprintRequest request) {
        return sprintService.complete(workspaceId, projectId, sprintId, request);
    }

    @PostMapping("/{sprintId}/tasks")
    public TaskDtos.TaskSummary addTask(@PathVariable Long workspaceId,
                                        @PathVariable Long projectId,
                                        @PathVariable Long sprintId,
                                        @Valid @RequestBody SprintDtos.AddSprintTaskRequest request) {
        return sprintService.addTask(workspaceId, projectId, sprintId, request.taskId());
    }

    @DeleteMapping("/{sprintId}/tasks/{taskId}")
    public ResponseEntity<Void> removeTask(@PathVariable Long workspaceId,
                                           @PathVariable Long projectId,
                                           @PathVariable Long sprintId,
                                           @PathVariable Long taskId) {
        sprintService.removeTask(workspaceId, projectId, sprintId, taskId);
        return ResponseEntity.noContent().build();
    }
}
