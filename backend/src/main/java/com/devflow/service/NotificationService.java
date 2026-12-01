package com.devflow.service;

import com.devflow.dto.NotificationDtos;
import com.devflow.entity.Notification;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.enums.NotificationType;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.NotificationRepository;
import com.devflow.util.PageRequestFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final NotificationStreamService streamService;
    private final MapperService mapper;

    public NotificationService(NotificationRepository notificationRepository,
                               NotificationStreamService streamService,
                               MapperService mapper) {
        this.notificationRepository = notificationRepository;
        this.streamService = streamService;
        this.mapper = mapper;
    }

    @Transactional
    public void notifyUser(User user, Workspace workspace, NotificationType type,
                           String title, String body, String link) {
        if (user == null) {
            return;
        }
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setWorkspace(workspace);
        notification.setType(type);
        notification.setTitle(title);
        notification.setBody(body);
        notification.setLink(link);
        Notification saved = notificationRepository.save(notification);
        NotificationDtos.NotificationResponse response = mapper.notification(saved);

        // Publish only after the transaction commits so the client never sees a
        // notification that was rolled back.
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    streamService.publish(saved.getUser().getId(), response);
                }
            });
        } else {
            streamService.publish(saved.getUser().getId(), response);
        }
    }

    @Transactional(readOnly = true)
    public Page<NotificationDtos.NotificationResponse> list(Long userId, boolean unreadOnly, Pageable pageable) {
        Pageable sorted = PageRequestFactory.withDefaultSort(pageable,
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<Notification> page = unreadOnly
                ? notificationRepository.findAllByUserIdAndReadAtIsNull(userId, sorted)
                : notificationRepository.findAllByUserId(userId, sorted);
        return page.map(mapper::notification);
    }

    @Transactional(readOnly = true)
    public long unreadCount(Long userId) {
        return notificationRepository.countByUserIdAndReadAtIsNull(userId);
    }

    @Transactional
    public NotificationDtos.NotificationResponse markRead(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
                .orElseThrow(() -> new NotFoundException("Notification not found."));
        if (notification.getReadAt() == null) {
            notification.setReadAt(Instant.now());
        }
        return mapper.notification(notification);
    }

    @Transactional
    public int markAllRead(Long userId) {
        return notificationRepository.markAllRead(userId, Instant.now());
    }
}
