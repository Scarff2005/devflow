package com.devflow.service;

import com.devflow.dto.WorkspaceDtos;
import com.devflow.entity.AuditLog;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.repository.AuditLogRepository;
import com.devflow.util.PageRequestFactory;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditLogRepository auditLogRepository;
    private final MapperService mapper;

    public AuditService(AuditLogRepository auditLogRepository, MapperService mapper) {
        this.auditLogRepository = auditLogRepository;
        this.mapper = mapper;
    }

    @Transactional
    public void record(Workspace workspace, User actor, String eventType, String details) {
        HttpServletRequest request = currentRequest();
        AuditLog audit = new AuditLog();
        audit.setWorkspace(workspace);
        audit.setActor(actor);
        audit.setEventType(eventType);
        audit.setDetails(truncate(details, 2000));
        if (request != null) {
            audit.setIpAddress(truncate(request.getRemoteAddr(), 60));
            audit.setUserAgent(truncate(request.getHeader("User-Agent"), 300));
        }
        try {
            auditLogRepository.save(audit);
        } catch (RuntimeException ex) {
            // Audit failures must not take down the user-facing request, but they
            // are logged for investigation.
            log.error("Could not persist audit event {}", eventType, ex);
        }
    }

    @Transactional(readOnly = true)
    public Page<WorkspaceDtos.AuditLogResponse> listForWorkspace(Long workspaceId, Pageable pageable) {
        return auditLogRepository.findAllByWorkspaceId(workspaceId,
                        PageRequestFactory.withDefaultSort(pageable, Sort.by(Sort.Direction.DESC, "createdAt")))
                .map(mapper::auditLog);
    }

    private HttpServletRequest currentRequest() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            return attributes.getRequest();
        }
        return null;
    }

    private String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
