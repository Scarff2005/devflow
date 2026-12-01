package com.devflow.service;

import com.devflow.dto.ActivityDtos;
import com.devflow.dto.GithubDtos;
import com.devflow.dto.NotificationDtos;
import com.devflow.dto.ProjectDtos;
import com.devflow.dto.SprintDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.dto.WorkspaceDtos;
import com.devflow.dto.common.UserRef;
import com.devflow.entity.ActivityLog;
import com.devflow.entity.AuditLog;
import com.devflow.entity.GithubRepository;
import com.devflow.entity.Label;
import com.devflow.entity.Notification;
import com.devflow.entity.ProjectMember;
import com.devflow.entity.PullRequest;
import com.devflow.entity.Sprint;
import com.devflow.entity.Task;
import com.devflow.entity.TaskBranch;
import com.devflow.entity.TaskComment;
import com.devflow.entity.User;
import com.devflow.entity.WebhookEvent;
import com.devflow.entity.WorkspaceMember;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;

@Component
public class MapperService {

    public UserRef user(User user) {
        return UserRef.from(user);
    }

    public TaskDtos.LabelResponse label(Label label) {
        return new TaskDtos.LabelResponse(label.getId(), label.getName(), label.getColor());
    }

    public List<TaskDtos.LabelResponse> labels(Iterable<Label> labels) {
        return java.util.stream.StreamSupport.stream(labels.spliterator(), false)
                .sorted(Comparator.comparing(Label::getName, String.CASE_INSENSITIVE_ORDER))
                .map(this::label)
                .toList();
    }

    public TaskDtos.SprintRef sprintRef(Sprint sprint) {
        return sprint == null ? null
                : new TaskDtos.SprintRef(sprint.getId(), sprint.getName(), sprint.getStatus());
    }

    public TaskDtos.TaskSummary taskSummary(Task task) {
        return new TaskDtos.TaskSummary(
                task.getId(),
                task.getTaskKey(),
                task.getProject().getId(),
                task.getProject().getKey(),
                task.getTitle(),
                task.getStatus(),
                task.getPriority(),
                user(task.getAssignee()),
                sprintRef(task.getSprint()),
                task.getDueDate(),
                task.isArchived(),
                task.getVersion(),
                labels(task.getLabels()),
                task.getUpdatedAt()
        );
    }

    public TaskDtos.TaskResponse taskResponse(Task task, long commentCount, long pullRequestCount, long branchCount) {
        return new TaskDtos.TaskResponse(
                task.getId(),
                task.getTaskKey(),
                task.getProject().getId(),
                task.getProject().getKey(),
                task.getTitle(),
                task.getDescription(),
                task.getStatus(),
                task.getPriority(),
                user(task.getAssignee()),
                user(task.getReporter()),
                sprintRef(task.getSprint()),
                task.getDueDate(),
                task.getCompletedAt(),
                task.isArchived(),
                task.getVersion(),
                labels(task.getLabels()),
                commentCount,
                pullRequestCount,
                branchCount,
                task.getCreatedAt(),
                task.getUpdatedAt()
        );
    }

    public TaskDtos.CommentResponse comment(TaskComment comment) {
        return new TaskDtos.CommentResponse(
                comment.getId(),
                user(comment.getAuthor()),
                comment.getBody(),
                comment.isEdited(),
                comment.getCreatedAt(),
                comment.getUpdatedAt()
        );
    }

    public TaskDtos.BranchResponse branch(TaskBranch branch) {
        return new TaskDtos.BranchResponse(
                branch.getId(),
                branch.getRepository().getId(),
                branch.getRepository().getFullName(),
                branch.getBranchName(),
                branch.getCreatedAt()
        );
    }

    public SprintDtos.SprintResponse sprint(Sprint sprint, long totalTasks, long doneTasks, long blockedTasks) {
        int progress = totalTasks == 0 ? 0 : (int) Math.round((doneTasks * 100.0) / totalTasks);
        return new SprintDtos.SprintResponse(
                sprint.getId(),
                sprint.getProject().getId(),
                sprint.getName(),
                sprint.getGoal(),
                sprint.getStatus(),
                sprint.getStartDate(),
                sprint.getEndDate(),
                sprint.getStartedAt(),
                sprint.getCompletedAt(),
                totalTasks,
                doneTasks,
                blockedTasks,
                progress,
                sprint.getCreatedAt()
        );
    }

    public GithubDtos.PullRequestResponse pullRequest(PullRequest pr) {
        return new GithubDtos.PullRequestResponse(
                pr.getId(),
                pr.getRepository().getId(),
                pr.getRepository().getFullName(),
                pr.getTask() == null ? null : pr.getTask().getId(),
                pr.getTask() == null ? null : pr.getTask().getTaskKey(),
                pr.getNumber(),
                pr.getTitle(),
                pr.getState(),
                pr.getAuthorLogin(),
                pr.getHeadBranch(),
                pr.getBaseBranch(),
                pr.getHtmlUrl(),
                pr.isDraft(),
                pr.getMergedAt(),
                pr.getOpenedAt(),
                pr.getChangedFiles(),
                pr.getAdditions(),
                pr.getDeletions(),
                pr.getUpdatedAt()
        );
    }

    public GithubDtos.RepositoryResponse repository(GithubRepository repository, long openPullRequests) {
        return new GithubDtos.RepositoryResponse(
                repository.getId(),
                repository.getProject().getId(),
                repository.getProject().getKey(),
                repository.getProject().getName(),
                repository.getOwnerLogin(),
                repository.getName(),
                repository.getFullName(),
                repository.getHtmlUrl(),
                repository.getDefaultBranch(),
                repository.isPrivateRepo(),
                repository.isWebhookConfigured(),
                repository.isDemo(),
                repository.getConnectedBy().getDisplayName(),
                repository.isActive(),
                openPullRequests,
                repository.getCreatedAt()
        );
    }

    public GithubDtos.WebhookEventResponse webhookEvent(WebhookEvent event) {
        return new GithubDtos.WebhookEventResponse(
                event.getId(),
                event.getDeliveryId(),
                event.getEventType(),
                event.getAction(),
                event.getRepositoryFullName(),
                event.getStatus(),
                event.isSimulated(),
                event.getErrorMessage(),
                event.getProcessedAt(),
                event.getCreatedAt()
        );
    }

    public NotificationDtos.NotificationResponse notification(Notification notification) {
        return new NotificationDtos.NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getTitle(),
                notification.getBody(),
                notification.getLink(),
                notification.getReadAt() != null,
                notification.getReadAt(),
                notification.getCreatedAt()
        );
    }

    public WorkspaceDtos.MemberResponse workspaceMember(WorkspaceMember member) {
        return new WorkspaceDtos.MemberResponse(
                member.getId(),
                user(member.getUser()),
                member.getRole(),
                member.getCreatedAt()
        );
    }

    public ProjectDtos.ProjectMemberResponse projectMember(ProjectMember member) {
        return new ProjectDtos.ProjectMemberResponse(
                member.getId(),
                user(member.getUser()),
                member.getCreatedAt()
        );
    }

    public ActivityDtos.ActivityResponse activity(ActivityLog log) {
        return new ActivityDtos.ActivityResponse(
                log.getId(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getSummary(),
                user(log.getActor()),
                log.getProject() == null ? null : log.getProject().getId(),
                log.getProject() == null ? null : log.getProject().getName(),
                log.getTask() == null ? null : log.getTask().getId(),
                log.getTask() == null ? null : log.getTask().getTaskKey(),
                log.getCreatedAt()
        );
    }

    public WorkspaceDtos.AuditLogResponse auditLog(AuditLog log) {
        return new WorkspaceDtos.AuditLogResponse(
                log.getId(),
                log.getEventType(),
                log.getDetails(),
                user(log.getActor()),
                log.getIpAddress(),
                log.getCreatedAt()
        );
    }
}
