package com.devflow.repository;

import com.devflow.entity.Label;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LabelRepository extends JpaRepository<Label, Long> {

    List<Label> findAllByProjectIdOrderByNameAsc(Long projectId);

    Optional<Label> findByIdAndProjectId(Long id, Long projectId);

    Optional<Label> findByProjectIdAndNameIgnoreCase(Long projectId, String name);

    boolean existsByProjectIdAndNameIgnoreCase(Long projectId, String name);
}
