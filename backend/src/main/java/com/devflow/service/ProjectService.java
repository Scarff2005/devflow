package com.devflow.service;

import com.devflow.dto.ProjectDtos;
import com.devflow.dto.TaskDtos;
import com.devflow.dto.common.PageResponse;
import com.devflow.entity.Label;
import com.devflow.entity.Project;
import com.devflow.entity.ProjectMember;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.NotificationType;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.exception.BusinessRuleException;
import com.devflow.exception.ConflictException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.LabelRepository;
import com.devflow.repository.ProjectMemberRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.devflow.repository.spec.ProjectSpecifications;
import com.devflow.security.CurrentUser;
import com.devflow.util.PageRequestFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class ProjectService {

    private static final Set<String> SORTABLE = Set.of(
            "name", "key", "status", "dueDate", "startDate", "createdAt", "updatedAt"
    );

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final LabelRepository labelRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final AccessService accessService;
    private final CurrentUser currentUser;
    private final AuditService auditService;
    private final ActivityService activityService;
    private final NotificationService notificationService;
    private final MapperService mapper;

    public ProjectService(ProjectRepository projectRepository,
                          ProjectMemberRepository projectMemberRepository,
                          WorkspaceRepository workspaceRepository,
                          WorkspaceMemberRepository workspaceMemberRepository,
                          LabelRepository labelRepository,
                          TaskRepository taskRepository,
                          UserRepository userRepository,
                          AccessService accessService,
                          CurrentUser currentUser,
                          AuditService auditService,
                          ActivityService activityService,
                          NotificationService notificationService,
                          MapperService mapper) {
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.workspaceRepository = workspaceRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.labelRepository = labelRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.currentUser = currentUser;
        this.auditService = auditService;
        this.activityService = activityService;
        this.notificationService = notificationService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProjectDtos.ProjectSummary> list(Long workspaceId, ProjectStatus status, String query,
                                                         int page, int size, String sort) {
        accessService.requireMember(workspaceId);
        Pageable pageable = PageRequestFactory.create(page, size, sort, SORTABLE, "updatedAt");
        Page<ProjectDtos.ProjectSummary> result = projectRepository
                .findAll(ProjectSpecifications.search(workspaceId, status, query), pageable)
                .map(this::summary);
        return PageResponse.of(result);
    }

    @Transactional
    public ProjectDtos.ProjectDetail create(Long workspaceId, ProjectDtos.CreateProjectRequest request) {
        WorkspaceMember actorMembership = accessService.requireManager(workspaceId);
        Workspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new NotFoundException("Workspace not found."));
        if (projectRepository.existsByWorkspaceIdAndKeyIgnoreCase(workspaceId, request.key())) {
            throw new ConflictException("A project with this key already exists in the workspace.");
        }
        User owner = requireWorkspaceMember(workspaceId, request.ownerId());
        validateDates(request.startDate(), request.dueDate());

        Project project = new Project();
        project.setWorkspace(workspace);
        project.setKey(request.key().toUpperCase(Locale.ROOT));
        project.setName(request.name().trim());
        project.setDescription(blankToNull(request.description()));
        project.setOwner(owner);
        project.setStartDate(request.startDate());
        project.setDueDate(request.dueDate());
        project.setStatus(ProjectStatus.ACTIVE);
        project.setNextTaskNumber(1);
        projectRepository.save(project);

        ProjectMember member = new ProjectMember();
        member.setProject(project);
        member.setUser(owner);
        projectMemberRepository.save(member);

        createDefaultLabels(project);
        activityService.record(workspace, project, null, actorMembership.getUser(),
                "PROJECT_CREATED", "PROJECT", project.getId(),
                actorMembership.getUser().getDisplayName() + " created project " + project.getName());
        auditService.record(workspace, actorMembership.getUser(), "PROJECT_CREATED",
                project.getKey() + " " + project.getName());
        return detail(project);
    }

    @Transactional(readOnly = true)
    public ProjectDtos.ProjectDetail get(Long workspaceId, Long projectId) {
        Project project = accessService.requireProject(workspaceId, projectId);
        return detail(project);
    }

    @Transactional
    public ProjectDtos.ProjectDetail update(Long workspaceId, Long projectId,
                                            ProjectDtos.UpdateProjectRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        User owner = requireWorkspaceMember(workspaceId, request.ownerId());
        validateDates(request.startDate(), request.dueDate());

        project.setName(request.name().trim());
        project.setDescription(blankToNull(request.description()));
        project.setStatus(request.status());
        project.setOwner(owner);
        project.setStartDate(request.startDate());
        project.setDueDate(request.dueDate());
        if (!projectMemberRepository.existsByProjectIdAndUserId(projectId, owner.getId())) {
            ProjectMember member = new ProjectMember();
            member.setProject(project);
            member.setUser(owner);
            projectMemberRepository.save(member);
        }

        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "PROJECT_UPDATED", "PROJECT", project.getId(),
                actor.getUser().getDisplayName() + " updated " + project.getKey());
        auditService.record(project.getWorkspace(), actor.getUser(), "PROJECT_UPDATED",
                project.getKey() + " status=" + project.getStatus());
        return detail(project);
    }

    @Transactional(readOnly = true)
    public List<ProjectDtos.ProjectMemberResponse> members(Long workspaceId, Long projectId) {
        accessService.requireProject(workspaceId, projectId);
        return projectMemberRepository.findAllByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .map(mapper::projectMember)
                .toList();
    }

    @Transactional
    public ProjectDtos.ProjectMemberResponse addMember(Long workspaceId, Long projectId, Long userId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        User user = requireWorkspaceMember(workspaceId, userId);
        if (projectMemberRepository.existsByProjectIdAndUserId(projectId, userId)) {
            throw new ConflictException("This person is already on the project.");
        }
        ProjectMember member = new ProjectMember();
        member.setProject(project);
        member.setUser(user);
        projectMemberRepository.save(member);

        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "PROJECT_MEMBER_ADDED", "PROJECT", projectId,
                user.getDisplayName() + " joined project " + project.getKey());
        notificationService.notifyUser(user, project.getWorkspace(), NotificationType.SYSTEM,
                "You were added to " + project.getName(),
                actor.getUser().getDisplayName() + " added you to the project team.",
                "/w/" + workspaceId + "/projects/" + projectId);
        return mapper.projectMember(member);
    }

    @Transactional
    public void removeMember(Long workspaceId, Long projectId, Long userId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        if (project.getOwner().getId().equals(userId)) {
            throw new BusinessRuleException("The project owner must remain on the project team.");
        }
        ProjectMember member = projectMemberRepository.findByProjectIdAndUserId(projectId, userId)
                .orElseThrow(() -> new NotFoundException("Project member not found."));
        projectMemberRepository.delete(member);
        activityService.record(project.getWorkspace(), project, null, actor.getUser(),
                "PROJECT_MEMBER_REMOVED", "PROJECT", projectId,
                member.getUser().getDisplayName() + " left project " + project.getKey());
    }

    @Transactional(readOnly = true)
    public PageResponse<com.devflow.dto.ActivityDtos.ActivityResponse> activity(Long workspaceId, Long projectId,
                                                                               int page, int size, String sort) {
        accessService.requireProject(workspaceId, projectId);
        Pageable pageable = PageRequestFactory.create(page, size, sort,
                Set.of("createdAt"), "createdAt");
        return PageResponse.of(activityService.forProject(projectId, pageable));
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.LabelResponse> labels(Long workspaceId, Long projectId) {
        accessService.requireProject(workspaceId, projectId);
        return labelRepository.findAllByProjectIdOrderByNameAsc(projectId).stream()
                .map(mapper::label)
                .toList();
    }

    @Transactional
    public TaskDtos.LabelResponse createLabel(Long workspaceId, Long projectId, TaskDtos.LabelRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        String name = request.name().trim();
        if (labelRepository.existsByProjectIdAndNameIgnoreCase(projectId, name)) {
            throw new ConflictException("A label with this name already exists.");
        }
        Label label = new Label();
        label.setProject(project);
        label.setName(name);
        label.setColor(request.color().toUpperCase(Locale.ROOT));
        labelRepository.save(label);
        auditService.record(project.getWorkspace(), actor.getUser(), "LABEL_CREATED",
                project.getKey() + " label " + name);
        return mapper.label(label);
    }

    @Transactional
    public TaskDtos.LabelResponse updateLabel(Long workspaceId, Long projectId, Long labelId,
                                              TaskDtos.LabelRequest request) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        Label label = labelRepository.findByIdAndProjectId(labelId, projectId)
                .orElseThrow(() -> new NotFoundException("Label not found."));
        String name = request.name().trim();
        labelRepository.findByProjectIdAndNameIgnoreCase(projectId, name)
                .filter(existing -> !existing.getId().equals(labelId))
                .ifPresent(existing -> {
                    throw new ConflictException("A label with this name already exists.");
                });
        label.setName(name);
        label.setColor(request.color().toUpperCase(Locale.ROOT));
        auditService.record(project.getWorkspace(), actor.getUser(), "LABEL_UPDATED",
                project.getKey() + " label " + name);
        return mapper.label(label);
    }

    @Transactional
    public void deleteLabel(Long workspaceId, Long projectId, Long labelId) {
        WorkspaceMember actor = accessService.requireManager(workspaceId);
        Project project = accessService.requireProject(workspaceId, projectId);
        Label label = labelRepository.findByIdAndProjectId(labelId, projectId)
                .orElseThrow(() -> new NotFoundException("Label not found."));
        labelRepository.delete(label);
        auditService.record(project.getWorkspace(), actor.getUser(), "LABEL_DELETED",
                project.getKey() + " label " + label.getName());
    }

    private ProjectDtos.ProjectDetail detail(Project project) {
        List<ProjectDtos.ProjectMemberResponse> members = projectMemberRepository
                .findAllByProjectIdOrderByCreatedAtAsc(project.getId()).stream()
                .map(mapper::projectMember)
                .toList();
        List<TaskDtos.LabelResponse> labels = labelRepository
                .findAllByProjectIdOrderByNameAsc(project.getId()).stream()
                .map(mapper::label)
                .toList();
        return new ProjectDtos.ProjectDetail(summary(project), members, labels);
    }

    private ProjectDtos.ProjectSummary summary(Project project) {
        long memberCount = projectMemberRepository.countByProjectId(project.getId());
        long taskCount = taskRepository.countByProjectIdAndArchivedFalse(project.getId());
        long doneCount = taskRepository.countByProjectIdAndArchivedFalseAndStatus(project.getId(), TaskStatus.DONE);
        return new ProjectDtos.ProjectSummary(
                project.getId(),
                project.getKey(),
                project.getName(),
                project.getDescription(),
                project.getStatus(),
                mapper.user(project.getOwner()),
                project.getStartDate(),
                project.getDueDate(),
                memberCount,
                taskCount,
                doneCount,
                project.getUpdatedAt()
        );
    }

    private User requireWorkspaceMember(Long workspaceId, Long userId) {
        if (userId == null || !workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, userId)) {
            throw new BusinessRuleException("The selected owner must be a member of this workspace.");
        }
        return userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found."));
    }

    private void validateDates(LocalDate startDate, LocalDate dueDate) {
        if (startDate != null && dueDate != null && dueDate.isBefore(startDate)) {
            throw new BusinessRuleException("Due date cannot be before the start date.");
        }
    }

    private void createDefaultLabels(Project project) {
        List<TaskDtos.LabelRequest> defaults = List.of(
                new TaskDtos.LabelRequest("bug", "#EF6A6A"),
                new TaskDtos.LabelRequest("feature", "#5B9BD5"),
                new TaskDtos.LabelRequest("improvement", "#63B38C"),
                new TaskDtos.LabelRequest("documentation", "#9AA4B2"),
                new TaskDtos.LabelRequest("tech-debt", "#E8A33D")
        );
        for (TaskDtos.LabelRequest item : defaults) {
            Label label = new Label();
            label.setProject(project);
            label.setName(item.name());
            label.setColor(item.color());
            labelRepository.save(label);
        }
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
