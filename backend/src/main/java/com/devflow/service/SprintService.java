package com.devflow.service;

import com.devflow.dto.SprintDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.entity.Project;
import com.devflow.entity.Sprint;
import com.devflow.entity.SprintTask;
import com.devflow.entity.Task;
import com.devflow.entity.User;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.SprintStatus;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.SprintRepository;
import com.devflow.repository.SprintTaskRepository;
import com.devflow.repository.TaskRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class SprintService {

    private final SprintRepository sprintRepository;
    private final SprintTaskRepository sprintTaskRepository;
    private final TaskRepository taskRepository;
    private final AccessService accessService;
    private final ActivityService activityService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final MapperService mapper;

    public SprintService(SprintRepository sprintRepository,
                         SprintTaskRepository sprintTaskRepository,
                         TaskRepository taskRepository,
                         AccessService accessService,
                         ActivityService activityService,
                         NotificationService notificationService,
                         AuditService auditService,
                         MapperService mapper) {
        this.sprintRepository = sprintRepository;
        this.sprintTaskRepository = sprintTaskRepository;
        this.taskRepository = taskRepository;
        this.accessService = accessService;
        this.activityService = activityService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<SprintDtos.SprintResponse> list(Long workspaceId, Long projectId) {
        accessService.requireProject(workspaceId, projectId);
        return sprintRepository.findAllByProjectIdOrderByStartDateDesc(projectId).stream()
                .map(this::stats)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SprintDtos.SprintResponse> activeForWorkspace(Long workspaceId) {
        accessService.requireMember(workspaceId);
        return sprintRepository.findAllByProjectWorkspaceIdAndStatusOrderByEndDateAsc(
                        workspaceId, SprintStatus.ACTIVE).stream()
                .map(this::stats)
                .toList();
    }

    @Transactional(readOnly = true)
    public SprintDtos.SprintDetailResponse get(Long workspaceId, Long projectId, Long sprintId) {
        accessService.requireProject(workspaceId, projectId);
        Sprint sprint = sprintRepository.findByIdAndProjectId(sprintId, projectId)
                .orElseThrow(() -> new NotFoundException("Sprint not found."));
        List<TaskDtos.TaskSummary> tasks = sprintTaskRepository.findAllBySprintIdOrderByCreatedAtAsc(sprintId).stream()
                .map(SprintTask::getTask)
                .map(mapper::taskSummary)
                .toList();
        return new SprintDtos.SprintDetailResponse(stats(sprint), tasks);
    }

    @Transactional(readOnly = true)
    public SprintDtos.SprintDetailResponse active(Long workspaceId, Long projectId) {
        accessService.requireProject(workspaceId, projectId);
        return sprintRepository.findFirstByProjectIdAndStatus(projectId, SprintStatus.ACTIVE)
                .map(sprint -> get(workspaceId, projectId, sprint.getId()))
                .orElse(null);
    }

    @Transactional
    public SprintDtos.SprintResponse create(Long workspaceId, Long projectId, SprintDtos.SprintRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        validateDates(request.startDate(), request.endDate());
        String name = request.name().trim();
        if (sprintRepository.existsByProjectIdAndNameIgnoreCase(projectId, name)) {
            throw new ConflictException("A sprint with this name already exists.");
        }

        Sprint sprint = new Sprint();
        sprint.setProject(project);
        sprint.setName(name);
        sprint.setGoal(blankToNull(request.goal()));
        sprint.setStartDate(request.startDate());
        sprint.setEndDate(request.endDate());
        sprint.setStatus(SprintStatus.PLANNED);
        sprintRepository.saveAndFlush(sprint);

        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "SPRINT_CREATED", "SPRINT", sprint.getId(),
                actor.getUser().getDisplayName() + " created " + sprint.getName());
        auditService.record(project.getWorkspace(), actor.getUser(), "SPRINT_CREATED",
                project.getKey() + " / " + sprint.getName());
        return stats(sprint);
    }

    @Transactional
    public SprintDtos.SprintResponse update(Long workspaceId, Long projectId, Long sprintId,
                                            SprintDtos.SprintRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Sprint sprint = sprintRepository.findByIdAndProjectId(sprintId, projectId)
                .orElseThrow(() -> new NotFoundException("Sprint not found."));
        if (sprint.getStatus() == SprintStatus.COMPLETED) {
            throw new BusinessRuleException("Completed sprints cannot be edited.");
        }
        validateDates(request.startDate(), request.endDate());
        String name = request.name().trim();
        sprintRepository.findAllByProjectIdOrderByStartDateDesc(projectId).stream()
                .filter(existing -> !existing.getId().equals(sprintId))
                .filter(existing -> existing.getName().equalsIgnoreCase(name))
                .findFirst()
                .ifPresent(existing -> {
                    throw new ConflictException("A sprint with this name already exists.");
                });
        sprint.setName(name);
        sprint.setGoal(blankToNull(request.goal()));
        sprint.setStartDate(request.startDate());
        sprint.setEndDate(request.endDate());
        auditService.record(project.getWorkspace(), actor.getUser(), "SPRINT_UPDATED", sprint.getName());
        return stats(sprint);
    }

    @Transactional
    public SprintDtos.SprintResponse start(Long workspaceId, Long projectId, Long sprintId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Sprint sprint = sprintRepository.findByIdForUpdate(sprintId)
                .filter(item -> item.getProject().getId().equals(projectId))
                .orElseThrow(() -> new NotFoundException("Sprint not found."));
        if (sprint.getStatus() != SprintStatus.PLANNED) {
            throw new BusinessRuleException("Only planned sprints can be started.");
        }
        if (sprintRepository.existsByProjectIdAndStatus(projectId, SprintStatus.ACTIVE)) {
            throw new ConflictException("Another sprint is already active in this project.");
        }
        if (sprintTaskRepository.countBySprintId(sprintId) == 0) {
            throw new BusinessRuleException("Add at least one task before starting the sprint.");
        }

        sprint.setStatus(SprintStatus.ACTIVE);
        sprint.setStartedAt(Instant.now());
        sprintTaskRepository.findAllBySprintIdOrderByCreatedAtAsc(sprintId).stream()
                .map(SprintTask::getTask)
                .filter(task -> task.getStatus() == TaskStatus.BACKLOG)
                .forEach(task -> task.setStatus(TaskStatus.TODO));
        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "SPRINT_STARTED", "SPRINT", sprint.getId(),
                actor.getUser().getDisplayName() + " started " + sprint.getName());
        auditService.record(project.getWorkspace(), actor.getUser(), "SPRINT_STARTED", sprint.getName());
        notifySprintAssignees(project, sprint, NotificationType.SPRINT_STARTED, "Sprint started: " + sprint.getName(),
                "The sprint runs until " + sprint.getEndDate() + ".");
        return stats(sprint);
    }

    @Transactional
    public SprintDtos.SprintResponse complete(Long workspaceId, Long projectId, Long sprintId,
                                              SprintDtos.CompleteSprintRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Sprint sprint = sprintRepository.findByIdForUpdate(sprintId)
                .filter(item -> item.getProject().getId().equals(projectId))
                .orElseThrow(() -> new NotFoundException("Sprint not found."));
        if (sprint.getStatus() != SprintStatus.ACTIVE) {
            throw new BusinessRuleException("Only the active sprint can be completed.");
        }

        Sprint target = null;
        if (request != null && request.moveIncompleteToSprintId() != null) {
            target = sprintRepository.findByIdAndProjectId(request.moveIncompleteToSprintId(), projectId)
                    .orElseThrow(() -> new BusinessRuleException("Target sprint was not found in this project."));
            if (target.getId().equals(sprintId) || target.getStatus() == SprintStatus.COMPLETED) {
                throw new BusinessRuleException("Choose a planned sprint for outstanding work.");
            }
        }

        List<SprintTask> assignments = sprintTaskRepository.findAllBySprintIdOrderByCreatedAtAsc(sprintId);
        List<Task> outstanding = assignments.stream()
                .map(SprintTask::getTask)
                .filter(task -> task.getStatus() != TaskStatus.DONE)
                .toList();
        for (Task task : outstanding) {
            if (target != null) {
                task.setSprint(target);
                if (!sprintTaskRepository.existsBySprintIdAndTaskId(target.getId(), task.getId())) {
                    SprintTask moved = new SprintTask();
                    moved.setSprint(target);
                    moved.setTask(task);
                    sprintTaskRepository.save(moved);
                }
            } else {
                task.setSprint(null);
                if (task.getStatus() == TaskStatus.IN_PROGRESS || task.getStatus() == TaskStatus.IN_REVIEW) {
                    task.setStatus(TaskStatus.TODO);
                }
            }
        }

        sprint.setStatus(SprintStatus.COMPLETED);
        sprint.setCompletedAt(Instant.now());
        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "SPRINT_COMPLETED", "SPRINT", sprint.getId(),
                actor.getUser().getDisplayName() + " completed " + sprint.getName()
                        + " with " + outstanding.size() + " outstanding task(s)");
        auditService.record(project.getWorkspace(), actor.getUser(), "SPRINT_COMPLETED",
                sprint.getName() + ", outstanding=" + outstanding.size()
                        + (target == null ? ", moved to backlog" : ", moved to " + target.getName()));
        notifySprintAssignees(project, sprint, NotificationType.SPRINT_COMPLETED,
                "Sprint completed: " + sprint.getName(),
                outstanding.size() + " task(s) carried forward.");
        return stats(sprint);
    }

    @Transactional
    public TaskDtos.TaskSummary addTask(Long workspaceId, Long projectId, Long sprintId, Long taskId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Sprint sprint = sprintRepository.findByIdAndProjectId(sprintId, projectId)
                .orElseThrow(() -> new NotFoundException("Sprint not found."));
        if (sprint.getStatus() == SprintStatus.COMPLETED) {
            throw new BusinessRuleException("Completed sprints cannot receive tasks.");
        }
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        if (task.isArchived()) {
            throw new BusinessRuleException("Restore the task before adding it to a sprint.");
        }
        if (task.getSprint() != null && !task.getSprint().getId().equals(sprintId)) {
            throw new ConflictException("The task is already assigned to another sprint.");
        }
        task.setSprint(sprint);
        if (sprint.getStatus() == SprintStatus.ACTIVE && task.getStatus() == TaskStatus.BACKLOG) {
            task.setStatus(TaskStatus.TODO);
        }
        if (!sprintTaskRepository.existsBySprintIdAndTaskId(sprintId, taskId)) {
            SprintTask assignment = new SprintTask();
            assignment.setSprint(sprint);
            assignment.setTask(task);
            sprintTaskRepository.save(assignment);
        }
        activityService.record(project.getWorkspace(), project, task, actor.getUser(),
                "SPRINT_TASK_ADDED", "SPRINT", sprint.getId(),
                actor.getUser().getDisplayName() + " added " + task.getTaskKey() + " to " + sprint.getName());
        return mapper.taskSummary(task);
    }

    @Transactional
    public void removeTask(Long workspaceId, Long projectId, Long sprintId, Long taskId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        requireProjectAcceptsWork(project);
        Sprint sprint = sprintRepository.findByIdAndProjectId(sprintId, projectId)
                .orElseThrow(() -> new NotFoundException("Sprint not found."));
        if (sprint.getStatus() == SprintStatus.COMPLETED) {
            throw new BusinessRuleException("Completed sprint history cannot be changed.");
        }
        Task task = taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
        if (task.getSprint() != null && task.getSprint().getId().equals(sprintId)) {
            task.setSprint(null);
        }
        sprintTaskRepository.findBySprintIdAndTaskId(sprintId, taskId)
                .ifPresent(sprintTaskRepository::delete);
        activityService.record(project.getWorkspace(), project, task, actor.getUser(),
                "SPRINT_TASK_REMOVED", "SPRINT", sprint.getId(),
                actor.getUser().getDisplayName() + " removed " + task.getTaskKey() + " from " + sprint.getName());
    }

    private SprintDtos.SprintResponse stats(Sprint sprint) {
        List<SprintTask> assignments = sprintTaskRepository.findAllBySprintIdOrderByCreatedAtAsc(sprint.getId());
        long total = assignments.size();
        long done = assignments.stream().filter(item -> item.getTask().getStatus() == TaskStatus.DONE).count();
        long blocked = assignments.stream().filter(item -> item.getTask().getStatus() == TaskStatus.BLOCKED).count();
        return mapper.sprint(sprint, total, done, blocked);
    }

    private void notifySprintAssignees(Project project, Sprint sprint, NotificationType type,
                                       String title, String body) {
        Set<Long> notified = new HashSet<>();
        sprintTaskRepository.findAllBySprintIdOrderByCreatedAtAsc(sprint.getId()).stream()
                .map(SprintTask::getTask)
                .map(Task::getAssignee)
                .filter(java.util.Objects::nonNull)
                .forEach(user -> {
                    if (notified.add(user.getId())) {
                        notificationService.notifyUser(user, project.getWorkspace(), type,
                                title, body, "/w/" + project.getWorkspace().getId()
                                        + "/projects/" + project.getId() + "/sprints");
                    }
                });
    }

    private void validateDates(LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new BusinessRuleException("End date cannot be before the start date.");
        }
    }

    private void requireProjectAcceptsWork(Project project) {
        if (project.getStatus() == ProjectStatus.ARCHIVED || project.getStatus() == ProjectStatus.COMPLETED) {
            throw new BusinessRuleException(
                    "This project is archived or completed. Reopen it before changing sprints.");
        }
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
