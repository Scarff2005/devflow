package com.devflow.repository;

import com.devflow.entity.WorkspaceInvitation;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WorkspaceInvitationRepository extends JpaRepository<WorkspaceInvitation, Long> {

    Optional<WorkspaceInvitation> findByToken(String token);

    @EntityGraph(attributePaths = "workspace")
    Optional<WorkspaceInvitation> findWithWorkspaceByToken(String token);

    List<WorkspaceInvitation> findAllByWorkspaceIdAndAcceptedAtIsNullOrderByCreatedAtDesc(Long workspaceId);

    boolean existsByWorkspaceIdAndEmailIgnoreCaseAndAcceptedAtIsNull(Long workspaceId, String email);

    List<WorkspaceInvitation> findAllByEmailIgnoreCaseAndAcceptedAtIsNull(String email);
}
