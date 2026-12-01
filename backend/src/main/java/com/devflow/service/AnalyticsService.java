package com.devflow.service;

import com.devflow.dto.AnalyticsDtos;
import com.devflow.dto.GithubDtos;
import com.devflow.dto.SprintDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.entity.Project;
import com.devflow.entity.Task;
import com.devflow.entity.enums.PullRequestState;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.PullRequestRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.projection.CompletionIntervalProjection;
import com.devflow.repository.projection.PriorityCountProjection;
import com.devflow.repository.projection.StatusCountProjection;
import com.devflow.repository.projection.WorkloadProjection;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class AnalyticsService {

    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;
    private final PullRequestRepository pullRequestRepository;
    private final SprintService sprintService;
    private final ActivityService activityService;
    private final AccessService accessService;
    private final MapperService mapper;

    public AnalyticsService(ProjectRepository projectRepository,
                            TaskRepository taskRepository,
                            PullRequestRepository pullRequestRepository,
                            SprintService sprintService,
                            ActivityService activityService,
                            AccessService accessService,
                            MapperService mapper) {
        this.projectRepository = projectRepository;
        this.taskRepository = taskRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.sprintService = sprintService;
        this.activityService = activityService;
        this.accessService = accessService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.DashboardResponse dashboard(Long workspaceId, Long currentUserId) {
        accessService.requireMember(workspaceId);

        long totalProjects = projectRepository.countByWorkspaceIdAndStatusNot(
                workspaceId, com.devflow.entity.enums.ProjectStatus.ARCHIVED);
        long totalTasks = taskRepository.countActiveByWorkspace(workspaceId);
        long completed = taskRepository.countByWorkspaceAndStatus(workspaceId, TaskStatus.DONE);
        long blocked = taskRepository.countByWorkspaceAndStatus(workspaceId, TaskStatus.BLOCKED);
        long overdue = taskRepository.countOverdueByWorkspace(workspaceId, TaskStatus.DONE, LocalDate.now());
        long completedLastWeek = taskRepository.countCompletedSince(workspaceId, TaskStatus.DONE,
                Instant.now().minus(7, ChronoUnit.DAYS));

        List<AnalyticsDtos.StatusCount> statuses = taskRepository.countByStatusForWorkspace(workspaceId).stream()
                .map(this::statusCount)
                .toList();
        List<AnalyticsDtos.PriorityCount> priorities = taskRepository.countByPriorityForWorkspace(workspaceId).stream()
                .map(this::priorityCount)
                .toList();
        List<AnalyticsDtos.WorkloadEntry> workload = taskRepository
                .findWorkloadForWorkspace(workspaceId, TaskStatus.DONE).stream()
                .map(this::workload)
                .toList();
        List<SprintDtos.SprintResponse> activeSprints = sprintService.activeForWorkspace(workspaceId);
        List<TaskDtos.TaskSummary> myTasks = taskRepository
                .findAllByAssigneeIdAndProjectWorkspaceIdAndArchivedFalseAndStatusNotOrderByDueDateAsc(
                        currentUserId, workspaceId, TaskStatus.DONE)
                .stream().limit(8).map(mapper::taskSummary).toList();
        List<GithubDtos.PullRequestResponse> recentPullRequests = pullRequestRepository
                .findAllByRepositoryWorkspaceIdOrderByUpdatedAtDesc(workspaceId, PageRequest.of(0, 5))
                .map(mapper::pullRequest)
                .getContent();

        return new AnalyticsDtos.DashboardResponse(
                totalProjects,
                totalTasks,
                totalTasks - completed,
                completed,
                blocked,
                overdue,
                completedLastWeek,
                statuses,
                priorities,
                workload,
                activeSprints,
                activityService.forWorkspace(workspaceId, PageRequest.of(0, 8)).getContent(),
                myTasks,
                recentPullRequests
        );
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.ProjectAnalyticsResponse projectAnalytics(Long workspaceId, Long projectId) {
        Project project = accessService.requireProject(workspaceId, projectId);
        long total = taskRepository.countByProjectIdAndArchivedFalse(projectId);
        long completed = taskRepository.countByProjectIdAndArchivedFalseAndStatus(projectId, TaskStatus.DONE);
        long blocked = taskRepository.countByProjectIdAndArchivedFalseAndStatus(projectId, TaskStatus.BLOCKED);
        long overdue = taskRepository.countByProjectIdAndArchivedFalseAndDueDateBeforeAndStatusNot(
                projectId, LocalDate.now(), TaskStatus.DONE);

        List<CompletionIntervalProjection> intervals = taskRepository.findCompletionIntervals(projectId, TaskStatus.DONE);
        Double averageHours = null;
        if (!intervals.isEmpty()) {
            double totalHours = intervals.stream()
                    .filter(item -> item.getCreatedAt() != null && item.getCompletedAt() != null)
                    .mapToDouble(item -> Math.max(0, Duration.between(item.getCreatedAt(), item.getCompletedAt()).toMinutes() / 60.0))
                    .average()
                    .orElse(0);
            averageHours = Math.round(totalHours * 10.0) / 10.0;
        }

        int completionRate = total == 0 ? 0 : (int) Math.round((completed * 100.0) / total);
        List<AnalyticsDtos.StatusCount> statuses = taskRepository.countByStatusForProject(projectId).stream()
                .map(this::statusCount)
                .toList();
        List<AnalyticsDtos.PriorityCount> priorities = taskRepository.countByPriorityForProject(projectId).stream()
                .map(this::priorityCount)
                .toList();
        List<AnalyticsDtos.WorkloadEntry> workload = taskRepository
                .findWorkloadForProject(projectId, TaskStatus.DONE).stream()
                .map(this::workload)
                .toList();

        return new AnalyticsDtos.ProjectAnalyticsResponse(
                project.getId(),
                project.getKey(),
                project.getName(),
                total,
                total - completed,
                completed,
                blocked,
                overdue,
                completionRate,
                averageHours,
                statuses,
                priorities,
                workload,
                sprintService.list(workspaceId, projectId),
                activityService.forProject(projectId, PageRequest.of(0, 10)).getContent()
        );
    }

    private AnalyticsDtos.StatusCount statusCount(StatusCountProjection projection) {
        return new AnalyticsDtos.StatusCount(projection.getStatus(), projection.getTaskCount());
    }

    private AnalyticsDtos.PriorityCount priorityCount(PriorityCountProjection projection) {
        return new AnalyticsDtos.PriorityCount(projection.getPriority(), projection.getTaskCount());
    }

    private AnalyticsDtos.WorkloadEntry workload(WorkloadProjection projection) {
        return new AnalyticsDtos.WorkloadEntry(projection.getUserId(), projection.getDisplayName(),
                projection.getTaskCount());
    }
}
