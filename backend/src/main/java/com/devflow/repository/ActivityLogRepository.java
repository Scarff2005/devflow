package com.devflow.repository;

import com.devflow.entity.ActivityLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, Long> {

    @EntityGraph(attributePaths = {"actor", "project", "task"})
    Page<ActivityLog> findAllByProjectId(Long projectId, Pageable pageable);

    @EntityGraph(attributePaths = {"actor", "project", "task"})
    Page<ActivityLog> findAllByWorkspaceId(Long workspaceId, Pageable pageable);

    @EntityGraph(attributePaths = {"actor"})
    Page<ActivityLog> findAllByTaskId(Long taskId, Pageable pageable);
}
