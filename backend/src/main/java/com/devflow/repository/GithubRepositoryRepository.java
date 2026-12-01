package com.devflow.repository;

import com.devflow.entity.GithubRepository;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GithubRepositoryRepository extends JpaRepository<GithubRepository, Long> {

    List<GithubRepository> findAllByWorkspaceIdAndActiveTrueOrderByNameAsc(Long workspaceId);

    List<GithubRepository> findAllByProjectIdAndActiveTrueOrderByNameAsc(Long projectId);

    Optional<GithubRepository> findByIdAndWorkspaceId(Long id, Long workspaceId);

    Optional<GithubRepository> findByFullNameIgnoreCaseAndActiveTrue(String fullName);

    boolean existsByFullNameIgnoreCase(String fullName);

    long countByWorkspaceIdAndActiveTrue(Long workspaceId);
}
