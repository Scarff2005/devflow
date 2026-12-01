package com.devflow.api;

import com.devflow.entity.Project;
import com.devflow.entity.Task;
import com.devflow.entity.User;
import com.devflow.entity.Workspace;
import com.devflow.entity.WorkspaceMember;
import com.devflow.entity.enums.ProjectStatus;
import com.devflow.entity.enums.TaskPriority;
import com.devflow.entity.enums.TaskStatus;
import com.devflow.entity.enums.UserStatus;
import com.devflow.entity.enums.WorkspaceRole;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.TaskRepository;
import com.devflow.repository.UserRepository;
import com.devflow.repository.WorkspaceMemberRepository;
import com.devflow.repository.WorkspaceRepository;
import com.devflow.security.AppUserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ApiSecurityIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private WorkspaceRepository workspaceRepository;

    @Autowired
    private WorkspaceMemberRepository memberRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private static final String PASSWORD = "Str0ng!Passw0rd";

    private User owner;
    private User developer;
    private User outsider;
    private Workspace alpha;
    private Workspace beta;
    private Project alphaProject;

    @BeforeEach
    void setUp() {
        owner = createUser("owner@test.local", "Owner");
        developer = createUser("developer@test.local", "Developer");
        outsider = createUser("outsider@test.local", "Outsider");

        alpha = workspace("Alpha", "alpha", owner);
        beta = workspace("Beta", "beta", outsider);

        member(alpha, owner, WorkspaceRole.WORKSPACE_OWNER);
        member(alpha, developer, WorkspaceRole.DEVELOPER);
        member(beta, outsider, WorkspaceRole.WORKSPACE_OWNER);

        alphaProject = new Project();
        alphaProject.setWorkspace(alpha);
        alphaProject.setKey("ALP");
        alphaProject.setName("Alpha project");
        alphaProject.setStatus(ProjectStatus.ACTIVE);
        alphaProject.setOwner(owner);
        projectRepository.saveAndFlush(alphaProject);
    }

    @Test
    void unauthenticatedApiRequestIsRejectedWithJsonError() throws Exception {
        mvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void developerCannotChangeWorkspaceIdentity() throws Exception {
        mvc.perform(patch("/api/workspaces/{workspaceId}", alpha.getId())
                        .with(user(new AppUserPrincipal(developer)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Renamed by a developer","description":"should not apply"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void ownerCanChangeWorkspaceIdentity() throws Exception {
        mvc.perform(patch("/api/workspaces/{workspaceId}", alpha.getId())
                        .with(user(new AppUserPrincipal(owner)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Alpha renamed","description":"updated"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Alpha renamed"));
    }

    @Test
    void nonMemberCannotSeeWorkspaceEvenWithAValidId() throws Exception {
        mvc.perform(get("/api/workspaces/{workspaceId}", beta.getId())
                        .with(user(new AppUserPrincipal(owner))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void projectFromAnotherWorkspaceIsNotReachableByGuessingIds() throws Exception {
        mvc.perform(get("/api/workspaces/{workspaceId}/projects/{projectId}/board",
                        beta.getId(), alphaProject.getId())
                        .with(user(new AppUserPrincipal(outsider))))
                .andExpect(status().isNotFound());
    }

    @Test
    void developerCannotCreateProjects() throws Exception {
        mvc.perform(post("/api/workspaces/{workspaceId}/projects", alpha.getId())
                        .with(user(new AppUserPrincipal(developer)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Unauthorised project","key":"NOPE","ownerId":%d}
                                """.formatted(developer.getId())))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginCreatesASessionThatAuthenticatesLaterRequests() throws Exception {
        MvcResult login = mvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"owner@test.local","password":"%s"}
                                """.formatted(PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value("owner@test.local"))
                .andReturn();

        mvc.perform(get("/api/auth/me").session((org.springframework.mock.web.MockHttpSession)
                        login.getRequest().getSession(false)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.displayName").value("Owner"));
    }

    @Test
    void wrongPasswordIsRejectedWithoutCreatingASession() throws Exception {
        mvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"owner@test.local","password":"wrong-password"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    @Test
    void taskStatusIsScopedToTheWorkspaceThatOwnsTheProject() throws Exception {
        Task task = new Task();
        task.setProject(alphaProject);
        task.setNumber(1);
        task.setTaskKey("ALP-1");
        task.setTitle("Scoped task");
        task.setStatus(TaskStatus.BACKLOG);
        task.setPriority(TaskPriority.MEDIUM);
        task.setReporter(owner);
        taskRepository.saveAndFlush(task);

        mvc.perform(patch("/api/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/status",
                        beta.getId(), alphaProject.getId(), task.getId())
                        .with(user(new AppUserPrincipal(outsider)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"TODO","version":0}
                                """))
                .andExpect(status().isNotFound());
    }

    private User createUser(String email, String displayName) {
        User user = new User();
        user.setEmail(email);
        user.setDisplayName(displayName);
        user.setPasswordHash(passwordEncoder.encode(PASSWORD));
        user.setStatus(UserStatus.ACTIVE);
        return userRepository.saveAndFlush(user);
    }

    private Workspace workspace(String name, String slug, User owner) {
        Workspace workspace = new Workspace();
        workspace.setName(name);
        workspace.setSlug(slug);
        workspace.setOwner(owner);
        return workspaceRepository.saveAndFlush(workspace);
    }

    private void member(Workspace workspace, User user, WorkspaceRole role) {
        WorkspaceMember member = new WorkspaceMember();
        member.setWorkspace(workspace);
        member.setUser(user);
        member.setRole(role);
        memberRepository.saveAndFlush(member);
    }
}
