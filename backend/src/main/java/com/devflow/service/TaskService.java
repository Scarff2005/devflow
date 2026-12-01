package com.devflow.service;

import com.devflow.dto.ActivityDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.dto.common.PageResponse;
import com.devflow.entity.Label;
import com.devflow.entity.Project;
import com.devflow.entity.Sprint;
import com.devflow.entity.SprintTask;
import com.devflow.entity.Task;
import com.devflow.entity.TaskBranch;
import com.devflow.entity.TaskComment;
import com.devflow.entity.User;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.SprintStatus;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.ForbiddenException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.LabelRepository;
import com.devflow.repository.ProjectMemberRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.PullRequestRepository;
import com.devflow.repository.SprintRepository;
import com.devflow.repository.SprintTaskRepository;
import com.devflow.repository.TaskBranchRepository;
import com.devflow.repository.TaskCommentRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.spec.TaskSpecifications;
import com.devflow.util.PageRequestFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class TaskService {

    private static final Set<String> SORTABLE = Set.of(
            "taskKey", "title", "status", "priority", "dueDate", "number", "createdAt", "updatedAt"
    );

    /**
     * Explicit workflow rules. The board rejects moves that skip the review
     * stage rather than silently accepting any status in the database.
     */
    private static final Map<TaskStatus, Set<TaskStatus>> TRANSITIONS = Map.of(
            TaskStatus.BACKLOG, Set.of(TaskStatus.TODO, TaskStatus.IN_PROGRESS, TaskStatus.BLOCKED),
            TaskStatus.TODO, Set.of(TaskStatus.BACKLOG, TaskStatus.IN_PROGRESS, TaskStatus.BLOCKED),
            TaskStatus.IN_PROGRESS, Set.of(TaskStatus.TODO, TaskStatus.IN_REVIEW, TaskStatus.DONE, TaskStatus.BLOCKED),
            TaskStatus.IN_REVIEW, Set.of(TaskStatus.IN_PROGRESS, TaskStatus.DONE, TaskStatus.BLOCKED),
            TaskStatus.BLOCKED, Set.of(TaskStatus.BACKLOG, TaskStatus.TODO, TaskStatus.IN_PROGRESS),
            TaskStatus.DONE, Set.of(TaskStatus.IN_PROGRESS)
    );

    private final TaskRepository taskRepository;
    private final TaskCommentRepository commentRepository;
    private final TaskBranchRepository branchRepository;
    private final PullRequestRepository pullRequestRepository;
    private final LabelRepository labelRepository;
    private final SprintRepository sprintRepository;
    private final SprintTaskRepository sprintTaskRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final UserRepository userRepository;
    private final AccessService accessService;
    private final ActivityService activityService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final MapperService mapper;

    public TaskService(TaskRepository taskRepository,
                       TaskCommentRepository commentRepository,
                       TaskBranchRepository branchRepository,
                       PullRequestRepository pullRequestRepository,
                       LabelRepository labelRepository,
                       SprintRepository sprintRepository,
                       SprintTaskRepository sprintTaskRepository,
                       ProjectRepository projectRepository,
                       ProjectMemberRepository projectMemberRepository,
                       UserRepository userRepository,
                       AccessService accessService,
                       ActivityService activityService,
                       NotificationService notificationService,
                       AuditService auditService,
                       MapperService mapper) {
        this.taskRepository = taskRepository;
        this.commentRepository = commentRepository;
        this.branchRepository = branchRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.labelRepository = labelRepository;
        this.sprintRepository = sprintRepository;
        this.sprintTaskRepository = sprintTaskRepository;
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.activityService = activityService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<TaskDtos.TaskSummary> search(Long workspaceId, Long projectId, TaskFilter filter,
                                                     int page, int size, String sort) {
        accessService.requireProject(workspaceId, projectId);
        Pageable pageable = PageRequestFactory.create(page, size, sort, SORTABLE, "updatedAt");
        Page<Task> tasks = taskRepository.findAll(TaskSpecifications.search(
                projectId,
                filter.status(),
                filter.priority(),
                filter.assigneeId(),
                filter.unassigned(),
                filter.labelId(),
                filter.sprintId(),
                filter.query(),
                filter.archived(),
                filter.overdue()
        ), pageable);
        return PageResponse.of(tasks.map(mapper::taskSummary));
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.TaskSummary> board(Long workspaceId, Long projectId) {
        accessService.requireProject(workspaceId, projectId);
        return taskRepository.findAllByProjectIdAndArchivedFalseOrderByNumberDesc(projectId).stream()
                .map(mapper::taskSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public TaskDtos.TaskDetailResponse get(Long workspaceId, Long projectId, Long taskId) {
        accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));

        List<TaskDtos.CommentResponse> comments = commentRepository
                .findAllByTaskIdOrderByCreatedAtAsc(taskId).stream()
                .map(mapper::comment)
                .toList();
        List<TaskDtos.BranchResponse> branches = branchRepository
                .findAllByTaskIdOrderByCreatedAtAsc(taskId).stream()
                .map(mapper::branch)
                .toList();
        List<com.devflow.dto.GithubDtos.PullRequestResponse> pullRequests = pullRequestRepository
                .findAllByTaskIdOrderByNumberDesc(taskId).stream()
                .map(mapper::pullRequest)
                .toList();
        Page<ActivityDtos.ActivityResponse> activity = activityService.forTask(taskId, PageRequest.of(0, 30));
        TaskDtos.TaskResponse response = mapper.taskResponse(task, comments.size(), pullRequests.size(), branches.size());
        return new TaskDtos.TaskDetailResponse(response, comments, branches, pullRequests, activity.getContent());
    }

    @Transactional
    public TaskDtos.TaskResponse create(Long workspaceId, Long projectId, TaskDtos.CreateTaskRequest request) {
        WorkspaceMember actorMembership = accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        if (project.getStatus() == ProjectStatus.ARCHIVED || project.getStatus() == ProjectStatus.COMPLETED) {
            throw new BusinessRuleException("Tasks cannot be created in an archived or completed project.");
        }

        // The row lock makes task-number allocation safe under concurrent creates.
        Project lockedProject = projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new NotFoundException("Project not found."));

        User actor = actorMembership.getUser();
        User assignee = resolveAssignee(projectId, request.assigneeId());
        Sprint sprint = resolveSprint(projectId, request.sprintId());

        int number = lockedProject.getNextTaskNumber();
        lockedProject.setNextTaskNumber(number + 1);

        Task task = new Task();
        task.setProject(lockedProject);
        task.setNumber(number);
        task.setTaskKey(lockedProject.getKey() + "-" + number);
        task.setTitle(request.title().trim());
        task.setDescription(blankToNull(request.description()));
        task.setStatus(sprint != null && sprint.getStatus() == SprintStatus.ACTIVE ? TaskStatus.TODO : TaskStatus.BACKLOG);
        task.setPriority(request.priority());
        task.setAssignee(assignee);
        task.setReporter(actor);
        task.setSprint(sprint);
        task.setDueDate(request.dueDate());
        updateLabels(task, request.labelIds(), projectId);
        taskRepository.saveAndFlush(task);

        if (sprint != null) {
            recordSprintAssignment(sprint, task);
        }

        activityService.record(project.getWorkspace(), project, task, actor,
                "TASK_CREATED", "TASK", task.getId(),
                actor.getDisplayName() + " created " + task.getTaskKey() + " " + task.getTitle());
        auditService.record(project.getWorkspace(), actor, "TASK_CREATED",
                task.getTaskKey() + " " + task.getTitle());
        if (assignee != null && !assignee.getId().equals(actor.getId())) {
            notificationService.notifyUser(assignee, project.getWorkspace(), NotificationType.TASK_ASSIGNED,
                    "You were assigned " + task.getTaskKey(),
                    task.getTitle(),
                    taskLink(project, task));
        }
        return mapper.taskResponse(task, 0, 0, 0);
    }

    @Transactional
    public TaskDtos.TaskResponse update(Long workspaceId, Long projectId, Long taskId,
                                        TaskDtos.UpdateTaskRequest request) {
        WorkspaceMember actorMembership = accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        assertVersion(task, request.version());
        if (task.isArchived()) {
            throw new BusinessRuleException("Restore the task before editing it.");
        }

        User assignee = resolveAssignee(projectId, request.assigneeId());
        Sprint sprint = resolveSprint(projectId, request.sprintId());
        boolean sprintChanged = (task.getSprint() == null) != (sprint == null)
                || (task.getSprint() != null && sprint != null && !task.getSprint().getId().equals(sprint.getId()));
        if (sprintChanged && actorMembership.getRole() == WorkspaceRole.DEVELOPER) {
            throw new ForbiddenException("Only project managers can move tasks between sprints.");
        }

        boolean assigneeChanged = (task.getAssignee() == null) != (assignee == null)
                || (task.getAssignee() != null && assignee != null && !task.getAssignee().getId().equals(assignee.getId()));

        task.setTitle(request.title().trim());
        task.setDescription(blankToNull(request.description()));
        task.setPriority(request.priority());
        task.setAssignee(assignee);
        task.setSprint(sprint);
        task.setDueDate(request.dueDate());
        if (sprint != null && task.getStatus() == TaskStatus.BACKLOG) {
            task.setStatus(TaskStatus.TODO);
        }
        if (request.labelIds() != null) {
            updateLabels(task, request.labelIds(), projectId);
        }
        taskRepository.saveAndFlush(task);
        if (sprint != null) {
            recordSprintAssignment(sprint, task);
        }

        User actor = actorMembership.getUser();
        activityService.record(project.getWorkspace(), project, task, actor,
                "TASK_UPDATED", "TASK", task.getId(),
                actor.getDisplayName() + " updated " + task.getTaskKey());
        auditService.record(project.getWorkspace(), actor, "TASK_UPDATED", task.getTaskKey());
        if (assigneeChanged && assignee != null && !assignee.getId().equals(actor.getId())) {
            notificationService.notifyUser(assignee, project.getWorkspace(), NotificationType.TASK_ASSIGNED,
                    "You were assigned " + task.getTaskKey(), task.getTitle(), taskLink(project, task));
        }
        return mapper.taskResponse(task,
                commentRepository.countByTaskId(taskId),
                pullRequestRepository.countByTaskId(taskId),
                branchRepository.countByTaskId(taskId));
    }

    @Transactional
    public TaskDtos.TaskResponse changeStatus(Long workspaceId, Long projectId, Long taskId,
                                              TaskDtos.ChangeStatusRequest request) {
        WorkspaceMember actorMembership = accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        assertVersion(task, request.version());
        if (task.isArchived()) {
            throw new BusinessRuleException("Restore the task before changing its status.");
        }
        TaskStatus previous = task.getStatus();
        if (previous == request.status()) {
            throw new BusinessRuleException("The task is already in " + previous + ".");
        }
        if (!TRANSITIONS.getOrDefault(previous, Set.of()).contains(request.status())) {
            throw new BusinessRuleException("Cannot move a task from " + previous + " to " + request.status() + ".");
        }

        task.setStatus(request.status());
        task.setCompletedAt(request.status() == TaskStatus.DONE ? Instant.now() : null);
        taskRepository.saveAndFlush(task);

        User actor = actorMembership.getUser();
        activityService.record(project.getWorkspace(), project, task, actor,
                "TASK_STATUS_CHANGED", "TASK", task.getId(),
                actor.getDisplayName() + " moved " + task.getTaskKey() + " from " + previous + " to " + request.status());
        auditService.record(project.getWorkspace(), actor, "TASK_STATUS_CHANGED",
                task.getTaskKey() + ": " + previous + " -> " + request.status());
        notifyTaskPeople(task, actor, NotificationType.TASK_STATUS_CHANGED,
                task.getTaskKey() + " is now " + human(request.status()),
                actor.getDisplayName() + " changed the status.", project);
        return mapper.taskResponse(task,
                commentRepository.countByTaskId(taskId),
                pullRequestRepository.countByTaskId(taskId),
                branchRepository.countByTaskId(taskId));
    }

    @Transactional
    public void archive(Long workspaceId, Long projectId, Long taskId, boolean archived) {
        WorkspaceMember actorMembership = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        task.setArchived(archived);
        taskRepository.saveAndFlush(task);
        User actor = actorMembership.getUser();
        activityService.record(project.getWorkspace(), project, task, actor,
                archived ? "TASK_ARCHIVED" : "TASK_RESTORED", "TASK", task.getId(),
                actor.getDisplayName() + (archived ? " archived " : " restored ") + task.getTaskKey());
        auditService.record(project.getWorkspace(), actor,
                archived ? "TASK_ARCHIVED" : "TASK_RESTORED", task.getTaskKey());
    }

    @Transactional
    public void delete(Long workspaceId, Long projectId, Long taskId) {
        WorkspaceMember actorMembership = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        if (task.getStatus() != TaskStatus.BACKLOG) {
            throw new BusinessRuleException("Only Backlog tasks can be deleted. Archive this task instead.");
        }
        if (commentRepository.countByTaskId(taskId) > 0
                || pullRequestRepository.countByTaskId(taskId) > 0
                || branchRepository.countByTaskId(taskId) > 0) {
            throw new BusinessRuleException("This task has comments or GitHub links. Archive it instead of deleting.");
        }
        auditService.record(project.getWorkspace(), actorMembership.getUser(), "TASK_DELETED",
                task.getTaskKey() + " " + task.getTitle());
        taskRepository.delete(task);
    }

    @Transactional(readOnly = true)
    public Page<ActivityDtos.ActivityResponse> activity(Long workspaceId, Long projectId, Long taskId,
                                                        Pageable pageable) {
        accessService.requireTask(workspaceId, projectId, taskId);
        return activityService.forTask(taskId, pageable);
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.CommentResponse> comments(Long workspaceId, Long projectId, Long taskId) {
        accessService.requireTask(workspaceId, projectId, taskId);
        return commentRepository.findAllByTaskIdOrderByCreatedAtAsc(taskId).stream()
                .map(mapper::comment)
                .toList();
    }

    @Transactional
    public TaskDtos.CommentResponse addComment(Long workspaceId, Long projectId, Long taskId,
                                               TaskDtos.CommentRequest request) {
        WorkspaceMember actorMembership = accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        if (task.isArchived()) {
            throw new BusinessRuleException("Restore the task before commenting on it.");
        }
        User actor = actorMembership.getUser();

        TaskComment comment = new TaskComment();
        comment.setTask(task);
        comment.setAuthor(actor);
        comment.setBody(request.body().trim());
        commentRepository.saveAndFlush(comment);

        activityService.record(project.getWorkspace(), project, task, actor,
                "COMMENT_ADDED", "COMMENT", comment.getId(),
                actor.getDisplayName() + " commented on " + task.getTaskKey());
        notifyTaskPeople(task, actor, NotificationType.COMMENT_ADDED,
                "New comment on " + task.getTaskKey(), truncate(request.body(), 180), project);
        return mapper.comment(comment);
    }

    @Transactional
    public TaskDtos.CommentResponse updateComment(Long workspaceId, Long projectId, Long taskId, Long commentId,
                                                  TaskDtos.CommentRequest request) {
        WorkspaceMember actorMembership = accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        if (task.isArchived()) {
            throw new BusinessRuleException("Restore the task before editing its comments.");
        }
        TaskComment comment = commentRepository.findByIdAndTaskId(commentId, taskId)
                .orElseThrow(() -> new NotFoundException("Comment not found."));
        if (!comment.getAuthor().getId().equals(actorMembership.getUser().getId())) {
            throw new ForbiddenException("You can only edit your own comments.");
        }
        comment.setBody(request.body().trim());
        comment.setEdited(true);
        activityService.record(project.getWorkspace(), project, task, actorMembership.getUser(),
                "COMMENT_EDITED", "COMMENT", comment.getId(),
                actorMembership.getUser().getDisplayName() + " edited a comment on " + task.getTaskKey());
        return mapper.comment(comment);
    }

    @Transactional
    public void deleteComment(Long workspaceId, Long projectId, Long taskId, Long commentId) {
        WorkspaceMember actorMembership = accessService.requireMember(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        if (task.isArchived()) {
            throw new BusinessRuleException("Restore the task before deleting its comments.");
        }
        TaskComment comment = commentRepository.findByIdAndTaskId(commentId, taskId)
                .orElseThrow(() -> new NotFoundException("Comment not found."));
        boolean author = comment.getAuthor().getId().equals(actorMembership.getUser().getId());
        if (!author && !accessService.isManager(actorMembership)) {
            throw new ForbiddenException("You can only delete your own comments.");
        }
        commentRepository.delete(comment);
        activityService.record(project.getWorkspace(), project, task, actorMembership.getUser(),
                "COMMENT_DELETED", "COMMENT", commentId,
                actorMembership.getUser().getDisplayName() + " deleted a comment on " + task.getTaskKey());
    }

    private void updateLabels(Task task, Set<Long> labelIds, Long projectId) {
        if (labelIds == null) {
            return;
        }
        Set<Label> labels = new LinkedHashSet<>();
        for (Long labelId : labelIds) {
            Label label = labelRepository.findByIdAndProjectId(labelId, projectId)
                    .orElseThrow(() -> new BusinessRuleException("One of the selected labels is not part of this project."));
            labels.add(label);
        }
        task.getLabels().clear();
        task.getLabels().addAll(labels);
    }

    private User resolveAssignee(Long projectId, Long assigneeId) {
        if (assigneeId == null) {
            return null;
        }
        if (!projectMemberRepository.existsByProjectIdAndUserId(projectId, assigneeId)) {
            throw new BusinessRuleException("The assignee must be a member of this project team.");
        }
        return userRepository.findById(assigneeId)
                .orElseThrow(() -> new NotFoundException("Assignee not found."));
    }

    private Sprint resolveSprint(Long projectId, Long sprintId) {
        if (sprintId == null) {
            return null;
        }
        Sprint sprint = sprintRepository.findByIdAndProjectId(sprintId, projectId)
                .orElseThrow(() -> new BusinessRuleException("The selected sprint is not part of this project."));
        if (sprint.getStatus() == SprintStatus.COMPLETED) {
            throw new BusinessRuleException("Completed sprints cannot receive tasks.");
        }
        return sprint;
    }

    private void recordSprintAssignment(Sprint sprint, Task task) {
        if (!sprintTaskRepository.existsBySprintIdAndTaskId(sprint.getId(), task.getId())) {
            SprintTask assignment = new SprintTask();
            assignment.setSprint(sprint);
            assignment.setTask(task);
            sprintTaskRepository.save(assignment);
        }
    }

    private void assertVersion(Task task, Long expectedVersion) {
        if (expectedVersion == null || !expectedVersion.equals(task.getVersion())) {
            throw new ConflictException("This task changed since you loaded it. Refresh and try again.");
        }
    }

    private void notifyTaskPeople(Task task, User actor, NotificationType type, String title, String body,
                                  Project project) {
        Set<Long> notified = new HashSet<>();
        if (task.getAssignee() != null && !task.getAssignee().getId().equals(actor.getId())) {
            notified.add(task.getAssignee().getId());
            notificationService.notifyUser(task.getAssignee(), project.getWorkspace(), type, title, body,
                    taskLink(project, task));
        }
        if (task.getReporter() != null && !task.getReporter().getId().equals(actor.getId())
                && !notified.contains(task.getReporter().getId())) {
            notificationService.notifyUser(task.getReporter(), project.getWorkspace(), type, title, body,
                    taskLink(project, task));
        }
    }

    private String taskLink(Project project, Task task) {
        return "/w/" + project.getWorkspace().getId() + "/projects/" + project.getId() + "/tasks/" + task.getId();
    }

    private void requireProjectAcceptsWork(Project project) {
        if (project.getStatus() == ProjectStatus.ARCHIVED || project.getStatus() == ProjectStatus.COMPLETED) {
            throw new BusinessRuleException(
                    "This project is archived or completed. Reopen it before changing tasks.");
        }
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max) + "…";
    }

    private String human(TaskStatus status) {
        return switch (status) {
            case BACKLOG -> "Backlog";
            case TODO -> "To Do";
            case IN_PROGRESS -> "In Progress";
            case IN_REVIEW -> "In Review";
            case DONE -> "Done";
            case BLOCKED -> "Blocked";
        };
    }
}
