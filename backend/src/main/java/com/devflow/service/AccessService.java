package com.devflow.service;

import com.devflow.entity.GithubRepository;
import com.devflow.entity.Project;
import com.devflow.entity.Task;
import com.devflow.entity.User;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.exception.ForbiddenException;
import com.devflow.exception.NotFoundException;
import com.devflow.repository.GithubRepositoryRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.security.AppUserPrincipal;
import com.devflow.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumSet;
import java.util.Set;

/**
 * Every workspace-scoped operation goes through this service. It is the single
 * place that turns "the caller supplied an ID" into "the caller is allowed to
 * touch this row". Controllers and services must not query child resources
 * directly by ID alone.
 */
@Service
public class AccessService {

    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;
    private final GithubRepositoryRepository githubRepositoryRepository;
    private final UserRepository userRepository;
    private final CurrentUser currentUser;

    public AccessService(WorkspaceMemberRepository workspaceMemberRepository,
                         ProjectRepository projectRepository,
                         TaskRepository taskRepository,
                         GithubRepositoryRepository githubRepositoryRepository,
                         UserRepository userRepository,
                         CurrentUser currentUser) {
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.projectRepository = projectRepository;
        this.taskRepository = taskRepository;
        this.githubRepositoryRepository = githubRepositoryRepository;
        this.userRepository = userRepository;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireMember(Long workspaceId) {
        AppUserPrincipal principal = currentUser.require();
        return workspaceMemberRepository.findByWorkspaceIdAndUserId(workspaceId, principal.getId())
                // A non-member should not be able to distinguish a missing workspace
                // from one they are not allowed to see.
                .orElseThrow(() -> new NotFoundException("Workspace not found."));
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireManager(Long workspaceId) {
        WorkspaceMember member = requireMember(workspaceId);
        if (!isManager(member)) {
            throw new ForbiddenException("Only workspace owners and project managers can perform this action.");
        }
        return member;
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireOwner(Long workspaceId) {
        WorkspaceMember member = requireMember(workspaceId);
        if (member.getRole() != WorkspaceRole.WORKSPACE_OWNER) {
            throw new ForbiddenException("Only the workspace owner can perform this action.");
        }
        return member;
    }

    @Transactional(readOnly = true)
    public Project requireProject(Long workspaceId, Long projectId) {
        requireMember(workspaceId);
        return projectRepository.findByIdAndWorkspaceId(projectId, workspaceId)
                .orElseThrow(() -> new NotFoundException("Project not found."));
    }

    @Transactional(readOnly = true)
    public Task requireTask(Long workspaceId, Long projectId, Long taskId) {
        requireProject(workspaceId, projectId);
        return taskRepository.findDetailedById(projectId, taskId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
    }

    @Transactional(readOnly = true)
    public GithubRepository requireRepository(Long workspaceId, Long repositoryId) {
        requireMember(workspaceId);
        return githubRepositoryRepository.findByIdAndWorkspaceId(repositoryId, workspaceId)
                .orElseThrow(() -> new NotFoundException("Repository not found."));
    }

    @Transactional(readOnly = true)
    public User requireUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found."));
    }

    public boolean isManager(WorkspaceMember member) {
        return member.getRole() == WorkspaceRole.WORKSPACE_OWNER
                || member.getRole() == WorkspaceRole.PROJECT_MANAGER;
    }

    public boolean isOwner(WorkspaceMember member) {
        return member.getRole() == WorkspaceRole.WORKSPACE_OWNER;
    }

    public Set<WorkspaceRole> managerRoles() {
        return EnumSet.of(WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.PROJECT_MANAGER);
    }
}
