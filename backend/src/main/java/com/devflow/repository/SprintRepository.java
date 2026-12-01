package com.devflow.repository;

import com.devflow.entity.Sprint;
import com.devflow.entity.enums.SprintStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SprintRepository extends JpaRepository<Sprint, Long> {

    List<Sprint> findAllByProjectIdOrderByStartDateDesc(Long projectId);

    List<Sprint> findAllByProjectWorkspaceIdAndStatusOrderByEndDateAsc(Long workspaceId, SprintStatus status);

    Optional<Sprint> findByIdAndProjectId(Long id, Long projectId);

    Optional<Sprint> findFirstByProjectIdAndStatus(Long projectId, SprintStatus status);

    boolean existsByProjectIdAndStatus(Long projectId, SprintStatus status);

    boolean existsByProjectIdAndNameIgnoreCase(Long projectId, String name);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Sprint s where s.id = :id")
    Optional<Sprint> findByIdForUpdate(@Param("id") Long id);

    long countByProjectIdAndStatus(Long projectId, SprintStatus status);
}
