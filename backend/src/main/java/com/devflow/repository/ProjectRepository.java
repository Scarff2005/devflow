package com.devflow.repository;

import com.devflow.entity.Project;
import com.devflow.entity.enums.ProjectStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, Long>, JpaSpecificationExecutor<Project> {

    Page<Project> findAllByWorkspaceId(Long workspaceId, Pageable pageable);

    List<Project> findAllByWorkspaceIdOrderByNameAsc(Long workspaceId);

    Optional<Project> findByIdAndWorkspaceId(Long id, Long workspaceId);

    boolean existsByWorkspaceIdAndKeyIgnoreCase(Long workspaceId, String key);

    long countByWorkspaceIdAndStatusNot(Long workspaceId, ProjectStatus status);

    long countByWorkspaceId(Long workspaceId);

    boolean existsByWorkspaceIdAndOwnerId(Long workspaceId, Long ownerId);

    /**
     * Locks the project row while allocating the next task number. This is what
     * keeps task keys unique when two developers create tasks at the same time.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Project p where p.id = :id")
    Optional<Project> findByIdForUpdate(@Param("id") Long id);
}
