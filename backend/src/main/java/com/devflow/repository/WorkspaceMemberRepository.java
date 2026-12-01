package com.devflow.repository;

import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface WorkspaceMemberRepository extends JpaRepository<WorkspaceMember, Long> {

    @Query("select m.workspace from WorkspaceMember m where m.user.id = :userId order by m.workspace.name asc")
    List<Workspace> findWorkspacesForUser(@Param("userId") Long userId);

    @EntityGraph(attributePaths = "workspace")
    List<WorkspaceMember> findAllByUserIdOrderByWorkspaceNameAsc(Long userId);

    Optional<WorkspaceMember> findByWorkspaceIdAndUserId(Long workspaceId, Long userId);

    boolean existsByWorkspaceIdAndUserId(Long workspaceId, Long userId);

    long countByWorkspaceId(Long workspaceId);

    long countByWorkspaceIdAndRole(Long workspaceId, com.devflow.entity.enums.WorkspaceRole role);

    @EntityGraph(attributePaths = "user")
    List<WorkspaceMember> findAllByWorkspaceIdOrderByCreatedAtAsc(Long workspaceId);
}
