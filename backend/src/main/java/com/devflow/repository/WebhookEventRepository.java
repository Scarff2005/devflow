package com.devflow.repository;

import com.devflow.entity.WebhookEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface WebhookEventRepository extends JpaRepository<WebhookEvent, Long> {

    Optional<WebhookEvent> findByDeliveryId(String deliveryId);

    Page<WebhookEvent> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Page<WebhookEvent> findAllByRepositoryFullNameOrderByCreatedAtDesc(String repositoryFullName, Pageable pageable);
}
