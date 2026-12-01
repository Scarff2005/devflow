package com.devflow.dto;

import com.devflow.dto.TaskDtos.TaskSummary;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;

import java.util.List;

public final class AnalyticsDtos {

    private AnalyticsDtos() {
    }

    public record StatusCount(TaskStatus status, long count) {
    }

    public record PriorityCount(TaskPriority priority, long count) {
    }

    public record WorkloadEntry(Long userId, String displayName, long openTasks) {
    }

    public record DashboardResponse(
            long totalProjects,
            long totalTasks,
            long openTasks,
            long completedTasks,
            long blockedTasks,
            long overdueTasks,
            long completedLast7Days,
            List<StatusCount> statusDistribution,
            List<PriorityCount> priorityDistribution,
            List<WorkloadEntry> workload,
            List<SprintDtos.SprintResponse> activeSprints,
            List<ActivityDtos.ActivityResponse> recentActivity,
            List<TaskSummary> myTasks,
            List<GithubDtos.PullRequestResponse> recentPullRequests
    ) {
    }

    public record ProjectAnalyticsResponse(
            Long projectId,
            String projectKey,
            String projectName,
            long totalTasks,
            long openTasks,
            long completedTasks,
            long blockedTasks,
            long overdueTasks,
            int completionRate,
            Double averageCompletionHours,
            List<StatusCount> statusDistribution,
            List<PriorityCount> priorityDistribution,
            List<WorkloadEntry> workload,
            List<SprintDtos.SprintResponse> sprints,
            List<ActivityDtos.ActivityResponse> recentActivity
    ) {
    }
}
