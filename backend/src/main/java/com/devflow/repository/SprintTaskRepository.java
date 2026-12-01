package com.devflow.repository;

import com.devflow.entity.SprintTask;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SprintTaskRepository extends JpaRepository<SprintTask, Long> {

    @EntityGraph(attributePaths = {"task", "task.assignee"})
    List<SprintTask> findAllBySprintIdOrderByCreatedAtAsc(Long sprintId);

    Optional<SprintTask> findBySprintIdAndTaskId(Long sprintId, Long taskId);

    boolean existsBySprintIdAndTaskId(Long sprintId, Long taskId);

    long countBySprintId(Long sprintId);
}
