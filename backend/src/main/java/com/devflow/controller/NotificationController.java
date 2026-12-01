package com.devflow.controller;

import com.devflow.dto.NotificationDtos;
import com.devflow.dto.common.MessageResponse;
import com.devflow.dto.common.PageResponse;
import com.devflow.security.AppUserPrincipal;
import com.devflow.service.NotificationService;
import com.devflow.service.NotificationStreamService;
import com.devflow.util.PageRequestFactory;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Set;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final NotificationStreamService streamService;

    public NotificationController(NotificationService notificationService,
                                  NotificationStreamService streamService) {
        this.notificationService = notificationService;
        this.streamService = streamService;
    }

    @GetMapping
    public PageResponse<NotificationDtos.NotificationResponse> list(
            @AuthenticationPrincipal AppUserPrincipal principal,
            @RequestParam(defaultValue = "false") boolean unreadOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return PageResponse.of(notificationService.list(principal.getId(), unreadOnly,
                PageRequestFactory.create(page, size, "createdAt,desc", Set.of("createdAt"), "createdAt")));
    }

    @GetMapping("/unread-count")
    public NotificationDtos.UnreadCountResponse unreadCount(@AuthenticationPrincipal AppUserPrincipal principal) {
        return new NotificationDtos.UnreadCountResponse(notificationService.unreadCount(principal.getId()));
    }

    @PostMapping("/{notificationId}/read")
    public NotificationDtos.NotificationResponse markRead(@AuthenticationPrincipal AppUserPrincipal principal,
                                                          @PathVariable Long notificationId) {
        return notificationService.markRead(notificationId, principal.getId());
    }

    @PostMapping("/read-all")
    public MessageResponse markAllRead(@AuthenticationPrincipal AppUserPrincipal principal) {
        int updated = notificationService.markAllRead(principal.getId());
        return new MessageResponse(updated + " notification(s) marked as read.");
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@AuthenticationPrincipal AppUserPrincipal principal) {
        return streamService.subscribe(principal.getId());
    }
}
