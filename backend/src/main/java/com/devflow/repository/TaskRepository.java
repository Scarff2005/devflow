package com.devflow.repository;

import com.devflow.entity.Task;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.repository.projection.CompletionIntervalProjection;
import com.devflow.repository.projection.PriorityCountProjection;
import com.devflow.repository.projection.StatusCountProjection;
import com.devflow.repository.projection.WorkloadProjection;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface TaskRepository extends JpaRepository<Task, Long>, JpaSpecificationExecutor<Task> {

    @EntityGraph(attributePaths = {"labels", "assignee", "reporter", "sprint", "project"})
    @Query("select t from Task t where t.id = :taskId and t.project.id = :projectId")
    Optional<Task> findDetailedById(@Param("projectId") Long projectId, @Param("taskId") Long taskId);

    Optional<Task> findByProjectIdAndTaskKeyIgnoreCase(Long projectId, String taskKey);

    @EntityGraph(attributePaths = {"labels", "assignee", "sprint"})
    List<Task> findAllByProjectIdAndArchivedFalseOrderByNumberDesc(Long projectId);

    @EntityGraph(attributePaths = {"labels", "assignee", "sprint"})
    List<Task> findAllBySprintIdAndArchivedFalseOrderByNumberAsc(Long sprintId);

    List<Task> findAllByAssigneeIdAndProjectWorkspaceIdAndArchivedFalseAndStatusNotOrderByDueDateAsc(
            Long assigneeId, Long workspaceId, TaskStatus status);

    List<Task> findTop10ByProjectIdAndArchivedFalseAndDueDateBetweenAndStatusNotOrderByDueDateAsc(
            Long projectId, LocalDate from, LocalDate to, TaskStatus status);

    long countByProjectIdAndArchivedFalse(Long projectId);

    long countByProjectIdAndArchivedFalseAndStatus(Long projectId, TaskStatus status);

    long countByProjectIdAndArchivedFalseAndStatusIn(Long projectId, Collection<TaskStatus> statuses);

    long countByProjectIdAndArchivedFalseAndDueDateBeforeAndStatusNot(Long projectId, LocalDate date, TaskStatus status);

    long countBySprintIdAndArchivedFalse(Long sprintId);

    long countBySprintIdAndArchivedFalseAndStatus(Long sprintId, TaskStatus status);

    long countBySprintIdAndArchivedFalseAndStatusNot(Long sprintId, TaskStatus status);

    long countByProjectIdAndArchivedFalseAndSprintIsNull(Long projectId);

    long countByProjectIdAndArchivedFalseAndSprintId(Long projectId, Long sprintId);

    @Query("""
            select t.status as status, count(t) as taskCount
            from Task t
            where t.project.id = :projectId and t.archived = false
            group by t.status
            """)
    List<StatusCountProjection> countByStatusForProject(@Param("projectId") Long projectId);

    @Query("""
            select t.priority as priority, count(t) as taskCount
            from Task t
            where t.project.id = :projectId and t.archived = false
            group by t.priority
            """)
    List<PriorityCountProjection> countByPriorityForProject(@Param("projectId") Long projectId);

    @Query("""
            select t.assignee.id as userId, t.assignee.displayName as displayName, count(t) as taskCount
            from Task t
            where t.project.id = :projectId and t.archived = false
              and t.status <> :doneStatus and t.assignee is not null
            group by t.assignee.id, t.assignee.displayName
            order by count(t) desc
            """)
    List<WorkloadProjection> findWorkloadForProject(@Param("projectId") Long projectId,
                                                    @Param("doneStatus") TaskStatus doneStatus);

    @Query("""
            select t.assignee.id as userId, t.assignee.displayName as displayName, count(t) as taskCount
            from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false
              and t.status <> :doneStatus and t.assignee is not null
            group by t.assignee.id, t.assignee.displayName
            order by count(t) desc
            """)
    List<WorkloadProjection> findWorkloadForWorkspace(@Param("workspaceId") Long workspaceId,
                                                      @Param("doneStatus") TaskStatus doneStatus);

    @Query("""
            select t.createdAt as createdAt, t.completedAt as completedAt
            from Task t
            where t.project.id = :projectId and t.archived = false
              and t.status = :doneStatus and t.completedAt is not null
            """)
    List<CompletionIntervalProjection> findCompletionIntervals(@Param("projectId") Long projectId,
                                                               @Param("doneStatus") TaskStatus doneStatus);

    @Query("select count(t) from Task t where t.project.workspace.id = :workspaceId and t.archived = false")
    long countActiveByWorkspace(@Param("workspaceId") Long workspaceId);

    @Query("""
            select count(t) from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false and t.status = :status
            """)
    long countByWorkspaceAndStatus(@Param("workspaceId") Long workspaceId,
                                   @Param("status") TaskStatus status);

    @Query("""
            select count(t) from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false
              and t.status <> :doneStatus and t.dueDate < :today
            """)
    long countOverdueByWorkspace(@Param("workspaceId") Long workspaceId,
                                 @Param("doneStatus") TaskStatus doneStatus,
                                 @Param("today") LocalDate today);

    @Query("""
            select count(t) from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false
              and t.status = :doneStatus and t.completedAt >= :since
            """)
    long countCompletedSince(@Param("workspaceId") Long workspaceId,
                             @Param("doneStatus") TaskStatus doneStatus,
                             @Param("since") Instant since);

    @Query("""
            select t.status as status, count(t) as taskCount
            from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false
            group by t.status
            """)
    List<StatusCountProjection> countByStatusForWorkspace(@Param("workspaceId") Long workspaceId);

    @Query("""
            select t.priority as priority, count(t) as taskCount
            from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false
            group by t.priority
            """)
    List<PriorityCountProjection> countByPriorityForWorkspace(@Param("workspaceId") Long workspaceId);

    @Query("""
            select t from Task t
            where t.project.workspace.id = :workspaceId and t.archived = false
              and t.status <> :doneStatus
            order by t.updatedAt desc
            """)
    List<Task> findRecentlyUpdatedInWorkspace(@Param("workspaceId") Long workspaceId,
                                              @Param("doneStatus") TaskStatus doneStatus,
                                              Pageable pageable);
}
