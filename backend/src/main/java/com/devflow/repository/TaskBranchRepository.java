package com.devflow.repository;

import com.devflow.entity.TaskBranch;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TaskBranchRepository extends JpaRepository<TaskBranch, Long> {

    @EntityGraph(attributePaths = "repository")
    List<TaskBranch> findAllByTaskIdOrderByCreatedAtAsc(Long taskId);

    Optional<TaskBranch> findByTaskIdAndBranchNameIgnoreCase(Long taskId, String branchName);

    Optional<TaskBranch> findByIdAndTaskId(Long id, Long taskId);

    boolean existsByTaskIdAndBranchNameIgnoreCase(Long taskId, String branchName);

    long countByTaskId(Long taskId);
}
