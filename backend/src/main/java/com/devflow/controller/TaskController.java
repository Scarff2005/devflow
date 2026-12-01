package com.devflow.controller;

import com.devflow.dto.ActivityDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.dto.common.PageResponse;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.service.TaskFilter;
import com.devflow.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}")
public class TaskController {

    private final TaskService taskService;

    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }

    @GetMapping("/tasks")
    public PageResponse<TaskDtos.TaskSummary> search(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority,
            @RequestParam(required = false) Long assigneeId,
            @RequestParam(defaultValue = "false") boolean unassigned,
            @RequestParam(required = false) Long labelId,
            @RequestParam(required = false) Long sprintId,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean archived,
            @RequestParam(defaultValue = "false") boolean overdue,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "updatedAt,desc") String sort) {
        TaskFilter filter = new TaskFilter(status, priority, assigneeId, unassigned,
                labelId, sprintId, q, archived, overdue);
        return taskService.search(workspaceId, projectId, filter, page, size, sort);
    }

    @GetMapping("/board")
    public List<TaskDtos.TaskSummary> board(@PathVariable Long workspaceId, @PathVariable Long projectId) {
        return taskService.board(workspaceId, projectId);
    }

    @PostMapping("/tasks")
    public ResponseEntity<TaskDtos.TaskResponse> create(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @Valid @RequestBody TaskDtos.CreateTaskRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(taskService.create(workspaceId, projectId, request));
    }

    @GetMapping("/tasks/{taskId}")
    public TaskDtos.TaskDetailResponse get(@PathVariable Long workspaceId,
                                           @PathVariable Long projectId,
                                           @PathVariable Long taskId) {
        return taskService.get(workspaceId, projectId, taskId);
    }

    @PutMapping("/tasks/{taskId}")
    public TaskDtos.TaskResponse update(@PathVariable Long workspaceId,
                                        @PathVariable Long projectId,
                                        @PathVariable Long taskId,
                                        @Valid @RequestBody TaskDtos.UpdateTaskRequest request) {
        return taskService.update(workspaceId, projectId, taskId, request);
    }

    @PatchMapping("/tasks/{taskId}/status")
    public TaskDtos.TaskResponse changeStatus(@PathVariable Long workspaceId,
                                              @PathVariable Long projectId,
                                              @PathVariable Long taskId,
                                              @Valid @RequestBody TaskDtos.ChangeStatusRequest request) {
        return taskService.changeStatus(workspaceId, projectId, taskId, request);
    }

    @PostMapping("/tasks/{taskId}/archive")
    public ResponseEntity<Void> archive(@PathVariable Long workspaceId,
                                        @PathVariable Long projectId,
                                        @PathVariable Long taskId) {
        taskService.archive(workspaceId, projectId, taskId, true);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/tasks/{taskId}/restore")
    public ResponseEntity<Void> restore(@PathVariable Long workspaceId,
                                        @PathVariable Long projectId,
                                        @PathVariable Long taskId) {
        taskService.archive(workspaceId, projectId, taskId, false);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/tasks/{taskId}")
    public ResponseEntity<Void> delete(@PathVariable Long workspaceId,
                                       @PathVariable Long projectId,
                                       @PathVariable Long taskId) {
        taskService.delete(workspaceId, projectId, taskId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/tasks/{taskId}/activity")
    public PageResponse<ActivityDtos.ActivityResponse> activity(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @PathVariable Long taskId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return PageResponse.of(taskService.activity(workspaceId, projectId, taskId,
                org.springframework.data.domain.PageRequest.of(page, Math.min(Math.max(size, 1), 100))));
    }

    @GetMapping("/tasks/{taskId}/comments")
    public List<TaskDtos.CommentResponse> comments(@PathVariable Long workspaceId,
                                                   @PathVariable Long projectId,
                                                   @PathVariable Long taskId) {
        return taskService.comments(workspaceId, projectId, taskId);
    }

    @PostMapping("/tasks/{taskId}/comments")
    public ResponseEntity<TaskDtos.CommentResponse> addComment(
            @PathVariable Long workspaceId,
            @PathVariable Long projectId,
            @PathVariable Long taskId,
            @Valid @RequestBody TaskDtos.CommentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(taskService.addComment(workspaceId, projectId, taskId, request));
    }

    @PatchMapping("/tasks/{taskId}/comments/{commentId}")
    public TaskDtos.CommentResponse updateComment(@PathVariable Long workspaceId,
                                                  @PathVariable Long projectId,
                                                  @PathVariable Long taskId,
                                                  @PathVariable Long commentId,
                                                  @Valid @RequestBody TaskDtos.CommentRequest request) {
        return taskService.updateComment(workspaceId, projectId, taskId, commentId, request);
    }

    @DeleteMapping("/tasks/{taskId}/comments/{commentId}")
    public ResponseEntity<Void> deleteComment(@PathVariable Long workspaceId,
                                              @PathVariable Long projectId,
                                              @PathVariable Long taskId,
                                              @PathVariable Long commentId) {
        taskService.deleteComment(workspaceId, projectId, taskId, commentId);
        return ResponseEntity.noContent().build();
    }
}
