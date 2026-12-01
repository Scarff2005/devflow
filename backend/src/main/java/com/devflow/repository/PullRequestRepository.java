package com.devflow.repository;

import com.devflow.entity.PullRequest;
import com.devflow.entity.enums.PullRequestState;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PullRequestRepository extends JpaRepository<PullRequest, Long> {

    @EntityGraph(attributePaths = {"task", "repository"})
    List<PullRequest> findAllByRepositoryIdOrderByNumberDesc(Long repositoryId);

    Optional<PullRequest> findByRepositoryIdAndNumber(Long repositoryId, int number);

    @EntityGraph(attributePaths = {"repository"})
    List<PullRequest> findAllByTaskIdOrderByNumberDesc(Long taskId);

    long countByRepositoryIdAndState(Long repositoryId, PullRequestState state);

    long countByTaskIdAndState(Long taskId, PullRequestState state);

    long countByTaskId(Long taskId);

    @EntityGraph(attributePaths = {"task", "repository"})
    Page<PullRequest> findAllByRepositoryWorkspaceIdOrderByUpdatedAtDesc(Long workspaceId, Pageable pageable);

    @EntityGraph(attributePaths = {"task", "repository"})
    List<PullRequest> findAllByRepositoryProjectIdOrderByUpdatedAtDesc(Long projectId);
}
