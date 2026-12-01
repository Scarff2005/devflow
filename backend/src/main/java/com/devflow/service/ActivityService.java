package com.devflow.service;

import com.devflow.dto.ActivityDtos;
import com.devflow.entity.ActivityLog;
import com.devflow.entity.Project;
import com.devflow.entity.Task;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.repository.ActivityLogRepository;
import com.devflow.util.PageRequestFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ActivityService {

    private final ActivityLogRepository activityLogRepository;
    private final MapperService mapper;

    public ActivityService(ActivityLogRepository activityLogRepository, MapperService mapper) {
        this.activityLogRepository = activityLogRepository;
        this.mapper = mapper;
    }

    @Transactional
    public void record(Workspace workspace, Project project, Task task, User actor,
                       String action, String entityType, Long entityId, String summary) {
        ActivityLog log = new ActivityLog();
        log.setWorkspace(workspace);
        log.setProject(project);
        log.setTask(task);
        log.setActor(actor);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setSummary(summary);
        activityLogRepository.save(log);
    }

    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "createdAt");

    @Transactional(readOnly = true)
    public Page<ActivityDtos.ActivityResponse> forProject(Long projectId, Pageable pageable) {
        return activityLogRepository.findAllByProjectId(projectId,
                        PageRequestFactory.withDefaultSort(pageable, NEWEST_FIRST))
                .map(mapper::activity);
    }

    @Transactional(readOnly = true)
    public Page<ActivityDtos.ActivityResponse> forWorkspace(Long workspaceId, Pageable pageable) {
        return activityLogRepository.findAllByWorkspaceId(workspaceId,
                        PageRequestFactory.withDefaultSort(pageable, NEWEST_FIRST))
                .map(mapper::activity);
    }

    @Transactional(readOnly = true)
    public Page<ActivityDtos.ActivityResponse> forTask(Long taskId, Pageable pageable) {
        return activityLogRepository.findAllByTaskId(taskId,
                        PageRequestFactory.withDefaultSort(pageable, NEWEST_FIRST))
                .map(mapper::activity);
    }
}
